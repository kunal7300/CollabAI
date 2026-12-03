import { useState } from "react";
import { createRoot } from "react-dom/client";
import { DocumentEditor } from "../../frontend/components/workspace/document-editor";
function Harness() {
  const [draft] = useState(() =>
    JSON.parse(
      sessionStorage.getItem("doc-test") ||
        '{"type":"doc","content":[{"type":"paragraph"}]}',
    ),
  );
  const [shown, show] = useState(true);
  return (
    <main>
      <button onClick={() => show(!shown)}>Switch tab</button>
      <div hidden={!shown}>
        <DocumentEditor
          readOnly={false}
          initial={draft}
          onUpdate={(doc) =>
            sessionStorage.setItem("doc-test", JSON.stringify(doc))
          }
        />
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
