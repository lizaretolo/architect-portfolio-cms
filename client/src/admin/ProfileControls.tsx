import { useAdmin } from "./adminStore";

/** Кнопка «Edit» для шапки и меню контактов (редактируются вместе) */
export function ProfileControls({ variant }: { variant: "header" | "drawer" }) {
  const { openProfile } = useAdmin();

  return (
    <div className={`adm-profile-controls adm-profile-controls--${variant}`}>
      <button type="button" className="adm-tool" onClick={openProfile}>
        Edit header &amp; contacts
      </button>
    </div>
  );
}
