import { useState } from "react";
import { hasPage, projectTitle } from "../projectPage/resolve";
import { Modal } from "./Modal";
import type { PageStart } from "./pageOps";
import type { AdminProject } from "./types";

interface Props {
  /** Один проект или (null) все проекты без страницы */
  project: AdminProject | null;
  projects: AdminProject[];
  onCreate: (start: PageStart) => void;
  onClose: () => void;
}

const STARTS: { id: PageStart; title: string; text: string }[] = [
  {
    id: "template",
    title: "Template",
    text:
      "Cover, “About the project”, images with text, project data (type, city, year) and a gallery of the project images. " +
      "Headings and data come from the project card, the texts stay empty for you to write.",
  },
  {
    id: "empty",
    title: "Empty page",
    text: "Only the cover with the main image of the project. Add the other slides yourself.",
  },
];

export function CreatePageModal({ project, projects, onCreate, onClose }: Props) {
  const [start, setStart] = useState<PageStart>("template");
  const targets = project ? [project] : projects.filter((p) => !hasPage(p));
  const name = (p: AdminProject) => projectTitle(p, "pl") || projectTitle(p, "en") || projectTitle(p, "uk") || "Untitled";

  return (
    <Modal
      title={project ? "Create page" : "Create pages for all projects"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--solid"
            disabled={targets.length === 0}
            onClick={() => onCreate(start)}
          >
            {project ? "Create page" : `Create ${targets.length} ${targets.length === 1 ? "page" : "pages"}`}
          </button>
        </>
      }
    >
      <div className="adm-form">
        <section className="adm-group">
          <h3>Start with</h3>
          <div className="adm-layouts adm-layouts--2" role="radiogroup" aria-label="Start with">
            {STARTS.map((s) => (
              <label key={s.id} className={`adm-layout ${start === s.id ? "is-on" : ""}`}>
                <input type="radio" name="page-start" checked={start === s.id} onChange={() => setStart(s.id)} />
                <b>{s.title}</b>
                <span>{s.text}</span>
              </label>
            ))}
          </div>
          <p className="adm-hint">
            The page address is taken from the project name and fixed: renaming the project later does not break links.
            You can change the address in Page settings. The page appears on the public site after you save.
          </p>
        </section>

        {!project && (
          <section className="adm-group">
            <h3>Projects without a page</h3>
            {targets.length === 0 ? (
              <p className="adm-hint">Every project already has a page.</p>
            ) : (
              <ul className="adm-plain-list">
                {targets.map((p) => (
                  <li key={p.id}>
                    {name(p)}
                    {p.hidden && <span className="adm-muted"> (hidden)</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
