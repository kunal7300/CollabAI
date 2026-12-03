export type SaveStatus =
  "Saved" | "Unsaved" | "Saving" | "Save failed" | "Version conflict";
export interface BoardChanges {
  sceneData?: Record<string, unknown>;
  documentContent?: Record<string, unknown>;
  name?: string;
}
interface Draft {
  version: number;
  changes: BoardChanges;
}
export class SaveQueue {
  private pending: BoardChanges = {};
  private writing: BoardChanges = {};
  private timer: ReturnType<typeof setTimeout> | undefined;
  private flight?: Promise<void>;
  private paused = false;
  constructor(
    public version: number,
    private write: (draft: BoardChanges, version: number) => Promise<number>,
    private store: (draft: Draft | null) => void,
    private status: (s: SaveStatus) => void,
  ) {}
  private persist() {
    this.store({
      version: this.version,
      changes: { ...this.writing, ...this.pending },
    });
  }
  change(changes: BoardChanges) {
    this.pending = { ...this.pending, ...changes };
    this.persist();
    if (this.paused) return;
    this.status("Unsaved");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush().catch(() => {});
    }, 1000);
  }
  stop() {
    clearTimeout(this.timer);
    this.paused = true;
  }
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.paused)
      throw Error("Resolve the save conflict before continuing.");
    if (this.flight) {
      await this.flight;
      return this.flush();
    }
    if (!Object.keys(this.pending).length) return;
    this.writing = this.pending;
    this.pending = {};
    this.status("Saving");
    this.persist();
    this.flight = (async () => {
      try {
        this.version = await this.write(this.writing, this.version);
        this.writing = {};
        if (Object.keys(this.pending).length) this.persist();
        else this.store(null);
      } catch (e) {
        this.pending = { ...this.writing, ...this.pending };
        this.writing = {};
        this.persist();
        this.paused =
          typeof e === "object" &&
          e !== null &&
          "code" in e &&
          e.code === "VERSION_CONFLICT";
        this.status(this.paused ? "Version conflict" : "Save failed");
        throw e;
      } finally {
        this.flight = undefined;
      }
    })();
    await this.flight;
    if (!this.paused) {
      if (Object.keys(this.pending).length) await this.flush();
      else this.status("Saved");
    }
  }
}
