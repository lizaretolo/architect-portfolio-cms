/** Маленькая схема раскладки слайда для карточек выбора в редакторе */
export function LayoutScheme({ id }: { id: string }) {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => <u key={i} />);
  let body;
  switch (id) {
    case "cover":
      body = (
        <span className="adm-ls-cover">
          <span className="adm-ls-cover-text">{lines(2)}</span>
        </span>
      );
      break;
    case "row":
      body = (
        <span className="adm-ls-cols">
          <i />
          <i />
          <i />
        </span>
      );
      break;
    case "mosaic":
      body = (
        <span className="adm-ls-mosaic">
          <i />
          <i />
          <i />
        </span>
      );
      break;
    case "media-text":
      body = (
        <span className="adm-ls-cols">
          <i />
          <i />
          <span className="adm-ls-text">{lines(4)}</span>
        </span>
      );
      break;
    case "text":
      body = <span className="adm-ls-text adm-ls-text--narrow">{lines(5)}</span>;
      break;
    case "columns":
      body = (
        <span className="adm-ls-cols">
          <span className="adm-ls-text">{lines(4)}</span>
          <span className="adm-ls-text">{lines(4)}</span>
          <span className="adm-ls-text">{lines(4)}</span>
        </span>
      );
      break;
    case "facts":
      body = (
        <span className="adm-ls-facts">
          {[0, 1, 2].map((k) => (
            <span key={k}>
              <u />
              <u />
            </span>
          ))}
        </span>
      );
      break;
    case "quote":
      body = (
        <span className="adm-ls-quote">
          <b>“</b>
          <span className="adm-ls-text">{lines(2)}</span>
        </span>
      );
      break;
    case "full":
      body = (
        <span className="adm-ls-full">
          <span className="adm-ls-cover-text">{lines(2)}</span>
        </span>
      );
      break;
    case "strip":
      body = (
        <span className="adm-ls-strip">
          <i />
          <i />
          <i />
          <i />
        </span>
      );
      break;
    case "compare":
      body = (
        <span className="adm-ls-compare">
          <i />
          <i />
          <b />
        </span>
      );
      break;
    case "numbers":
      body = (
        <span className="adm-ls-numbers">
          {[0, 1, 2].map((k) => (
            <span key={k}>
              <b>{k + 1}</b>
              <u />
            </span>
          ))}
        </span>
      );
      break;
    case "steps":
      body = (
        <span className="adm-ls-steps">
          {[0, 1, 2].map((k) => (
            <span key={k}>
              <b />
              <u />
              <u />
            </span>
          ))}
        </span>
      );
      break;
    case "sticky":
      body = (
        <span className="adm-ls-sticky">
          <span className="adm-ls-text">{lines(3)}</span>
          <span className="adm-ls-sticky-media">
            <i />
            <i />
            <i />
          </span>
        </span>
      );
      break;
    case "carousel":
      body = (
        <span className="adm-ls-carousel">
          <i />
          <i />
          <i />
          <em>
            <b />
            <b />
            <b />
            <b />
          </em>
        </span>
      );
      break;
    case "masonry":
      body = (
        <span className="adm-ls-masonry">
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <i key={k} />
          ))}
        </span>
      );
      break;
    case "plan":
      body = (
        <span className="adm-ls-plan">
          <i />
          <span>
            {[0, 1, 2].map((k) => (
              <span key={k}>
                <u />
                <u />
              </span>
            ))}
          </span>
        </span>
      );
      break;
    case "offset":
      body = (
        <span className="adm-ls-offset">
          <i />
          <span>
            <u />
            <u />
            <i />
          </span>
        </span>
      );
      break;
    case "chapter":
      body = (
        <span className="adm-ls-chapter">
          <small>01</small>
          <b />
          <u />
        </span>
      );
      break;
    case "quote-image":
      body = (
        <span className="adm-ls-qi">
          <i />
          <span>
            <b>“</b>
            <span className="adm-ls-text">{lines(3)}</span>
          </span>
        </span>
      );
      break;
    case "panorama":
      body = (
        <span className="adm-ls-pano">
          <i />
        </span>
      );
      break;
    case "credits":
      body = (
        <span className="adm-ls-credits">
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <span key={k}>
              <u />
              <u />
            </span>
          ))}
        </span>
      );
      break;
    case "divider":
      body = <span className="adm-ls-divider" />;
      break;
    default:
      body = <span className="adm-ls-text">{lines(3)}</span>;
  }
  return (
    <span className="adm-ls" aria-hidden="true">
      {body}
    </span>
  );
}
