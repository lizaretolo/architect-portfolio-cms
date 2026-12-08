import type { Project } from "../../../types/project";
import type { OldProjects } from "../../../api/portfolio";
import { ProjectCard } from "./ProjectCard";
import { Language, translations } from "../../../data/translations";
import { useAdminSlots } from "../../../admin/slots";

import { SiteLink } from "../../ui/SiteLink";
interface ProjectsSectionProps {
  projects: Project[];
  lang: Language;
  /** Ссылка на сайт со старыми проектами. Без адреса или текста её на сайте нет */
  oldProjects?: OldProjects;
  /** Есть ещё не показанные проекты: под сеткой появляется кнопка */
  hasMore?: boolean;
  onLoadMore?: () => void;
}

export function ProjectsSection({ projects, lang, oldProjects, hasMore, onLoadMore }: ProjectsSectionProps) {
  const t = translations[lang].projects;
  const slots = useAdminSlots();

  const showLink = !!oldProjects && !!oldProjects.url && !!oldProjects.text;
  const moreControls = oldProjects ? slots?.oldProjectsControls?.(oldProjects) : null;

  // Чётное число проектов: последняя карточка справа, а слева под предыдущей пусто, туда и встаёт ссылка.
  // Нечётное: ссылка идёт отдельной строкой под сеткой, у левого края
  // Два проекта: ссылка справа под второй карточкой (шторка первой открывается вбок и её не закрывает)
  const right = projects.length === 2;
  const beside = projects.length >= 4 && projects.length % 2 === 0;

  const more =
    oldProjects && (showLink || moreControls) ? (
      <div className={`projects-more ${beside ? "projects-more--beside" : ""} ${right ? "projects-more--right" : ""}`}>
        {showLink && (
          <SiteLink className="projects-more-link" href={oldProjects.url} target="_blank" rel="noopener noreferrer">
            {oldProjects.text}
          </SiteLink>
        )}
        {moreControls}
      </div>
    ) : null;

  return (
    <section className="projects-section" id="projekty">
      <div className="section-heading">
        <p className="eyebrow">{t.eyebrow}</p>
        <h2>{t.title}</h2>
      </div>

      {slots?.projectsHeader && <div className="adm-section-actions">{slots.projectsHeader}</div>}

      <div className="project-grid">
        {projects.map((project, index) => (
          <ProjectCard
            key={project.id ?? `${project.number}-${index}`}
            project={project}
            index={index}
            isLast={index === projects.length - 1}
          />
        ))}
        {beside && more}
      </div>

      {!beside && more}

      {hasMore && onLoadMore && (
        <div className="projects-loadmore">
          <button type="button" className="projects-loadmore-btn" onClick={onLoadMore}>
            {t.more}
          </button>
        </div>
      )}
    </section>
  );
}
