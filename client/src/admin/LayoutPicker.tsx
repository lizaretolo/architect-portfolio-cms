import { LAYOUT_GROUPS, LAYOUT_LIST, layoutGroup } from "../projectPage/layouts/registry";
import { LayoutScheme } from "./LayoutScheme";
import { Modal } from "./Modal";

interface Props {
  /** Раскладка слайда сейчас (подсвечивается); null: новый слайд */
  current: string | null;
  onPick: (id: string) => void;
  onClose: () => void;
}

/**
 * Окно выбора раскладки слайда: крупные карточки по разделам (Images, Images + text, Text,
 * Facts & process, Separators) со схемой, названием и коротким описанием. Открывается кнопкой
 * «Change layout…» в окне слайда и первым шагом при «+ Add slide».
 */
export function LayoutPicker({ current, onPick, onClose }: Props) {
  return (
    <Modal title={current ? "Change layout" : "Choose a layout for the new slide"} onClose={onClose} wide className="adm-modal--picker">
      <div className="adm-picker-groups">
        {LAYOUT_GROUPS.map((g) => {
          const list = LAYOUT_LIST.filter((l) => layoutGroup(l.id) === g.id);
          if (list.length === 0) return null;
          return (
            <section key={g.id} className="adm-picker-group">
              <h3>
                {g.label} <small>{list.length}</small>
              </h3>
              <div className="adm-picker-cards">
                {list.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className={`adm-pick-card ${current === l.id ? "is-on" : ""}`}
                    aria-pressed={current === l.id}
                    onClick={() => onPick(l.id)}
                  >
                    <LayoutScheme id={l.id} />
                    <b>
                      {l.label}
                      {current === l.id && <em>Current</em>}
                    </b>
                    <span className="adm-pick-hint">{l.hint}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
