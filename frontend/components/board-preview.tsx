import {
  Bot,
  Check,
  MessageSquareText,
  MousePointer2,
  PencilLine,
  Sparkles,
  WandSparkles,
} from "lucide-react";
export function BoardPreview() {
  return (
    <figure
      id="workspace"
      className="preview"
      aria-label="Illustration of a product strategy board"
    >
      <div className="preview-head">
        <div className="lights" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <span>
          <Bot size={16} /> AI workspace
        </span>
      </div>
      <div className="preview-body">
        <div className="preview-tools" aria-hidden="true">
          {[MousePointer2, PencilLine, WandSparkles, MessageSquareText].map(
            (Icon, i) => (
              <i key={i}>
                <Icon size={17} />
              </i>
            ),
          )}
        </div>
        <div className="preview-paper">
          <svg
            className="connectors"
            viewBox="0 0 500 430"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M74 99 C203 169 303 96 414 116 M401 134 C386 190 264 215 173 264 M176 277 C279 254 294 344 404 340" />
          </svg>
          <div className="chip goal">User goal</div>
          <div className="chip context">AI expands context</div>
          <div className="chip sketch">Sketch the flow</div>
          <div className="chip ship">Ship-ready plan</div>
          <div className="synthesis">
            <strong>
              <Sparkles size={16} />
              AI synthesis
            </strong>
            {[
              "Map the decision path",
              "Find missing assumptions",
              "Create next actions",
            ].map((x) => (
              <span key={x}>
                <Check size={14} />
                {x}
              </span>
            ))}
          </div>
          <figcaption>
            <strong>Product strategy board</strong>
            <span>From sketch to structured plan</span>
          </figcaption>
        </div>
      </div>
    </figure>
  );
}
