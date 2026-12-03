import Link from "next/link";
import {
  BrainCircuit,
  Layers3,
  MessageSquareText,
  Sparkles,
  FileText,
  Workflow,
} from "lucide-react";
import { Brand } from "../components/brand";
import { BoardPreview } from "../components/board-preview";
import "./landing.css";
const steps = [
  "Start with a blank board or AI prompt",
  "Turn rough thoughts into visual structure",
  "Refine, archive, and revisit every project",
];
const capabilities = [
  {
    title: "Think with an AI partner",
    text: "Ask for diagrams, summaries, next steps, and structured plans without leaving the canvas.",
    Icon: BrainCircuit,
  },
  {
    title: "Organize messy ideas",
    text: "Group sketches, notes, flows, and references into boards that stay readable as work grows.",
    Icon: Layers3,
  },
  {
    title: "Move from prompt to board",
    text: "Capture strategy sessions, product flows, and research threads as visual working documents.",
    Icon: MessageSquareText,
  },
];
export default function Home() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="graph-bg">
        <header className="wrap nav">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="#workspace">Workspace</a>
            <a href="#workflow">Workflow</a>
            <a href="#features">Features</a>
          </nav>
          <div className="actions">
            <Link href="/sign-in" className="sign">
              Sign in
            </Link>
            <Link className="btn dark" href="/dashboard">
              Open dashboard
            </Link>
          </div>
        </header>
        <main id="main" className="wrap hero">
          <div className="hero-copy">
            <span className="badge">
              <Sparkles size={17} /> Agentic canvas for ideas, systems, and
              strategy
            </span>
            <h1>Build clearer ideas on an AI whiteboard.</h1>
            <p>
              CollabAI helps teams turn rough thinking into structured diagrams,
              visual notes, and project boards with an AI collaborator built
              into the workspace.
            </p>
            <div className="actions">
              <Link href="/dashboard?create=1" className="btn primary">
                Create your first board
              </Link>
              <a href="#workspace" className="btn">
                View workspace
              </a>
            </div>
            <div className="hero-facts">
              <div>
                <strong>AI</strong>assisted thinking
              </div>
              <div>
                <strong>∞</strong>canvas space
              </div>
              <div>
                <strong>1</strong>place for projects
              </div>
            </div>
          </div>
          <BoardPreview />
        </main>
      </div>
      <section id="workflow" className="section">
        <div className="wrap workflow">
          <div>
            <p className="eyebrow">Productive canvas</p>
            <h2>A landing place for the work before the work.</h2>
            <p className="lead">
              Capture discovery sessions, architecture ideas, product flows, and
              planning notes in a workspace that can reason with you.
            </p>
          </div>
          <ol>
            {steps.map((s, i) => (
              <li key={s}>
                <b>{i + 1}</b>
                {s}
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section id="features" className="section washed">
        <div className="wrap">
          <p className="eyebrow">Capabilities</p>
          <div className="section-title">
            <h2>
              Everything on the board can become the next useful artifact.
            </h2>
            <Link className="btn" href="/dashboard">
              Open dashboard
            </Link>
          </div>
          <div className="cards">
            {capabilities.map(({ title, text, Icon }) => (
              <article className="panel" key={title}>
                <span className="icon-box">
                  <Icon size={22} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap workflow">
          <div>
            <p className="eyebrow">Documents to diagrams</p>
            <h2>Give your source material a shape.</h2>
            <p className="lead">
              Work with flowcharts, architecture diagrams, mind maps, and
              wireframes on the same canvas.
            </p>
            <Link className="btn primary" href="/dashboard?create=1">
              Create a board
            </Link>
          </div>
          <figure className="document-preview">
            <FileText />
            <span>Project brief</span>
            <i />
            <Workflow />
            <span>Editable diagram</span>
          </figure>
        </div>
      </section>
      <footer className="wrap nav">
        <Brand />
        <Link href="/dashboard">Open workspace</Link>
      </footer>
    </>
  );
}
