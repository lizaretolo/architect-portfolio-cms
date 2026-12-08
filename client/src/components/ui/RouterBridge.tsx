import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { notifyRouteCommitted, savedScroll, setCurrentPath, setRouterNavigate } from "../../utils/navigation";

/**
 * Невидимый компонент внутри BrowserRouter:
 *  - даёт обычному коду (SiteLink, карусель) функцию navigate;
 *  - при переходе на новую страницу прокручивает её наверх (кнопки «назад» и «вперёд» браузер
 *    возвращает на прежнее место сам);
 *  - сообщает анимации перехода, что новая страница готова.
 */
export function RouterBridge() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const type = useNavigationType();
  const first = useRef(true);

  useLayoutEffect(() => {
    setRouterNavigate(navigate);
  }, [navigate]);

  useLayoutEffect(() => {
    setCurrentPath(pathname);
    // Обычный переход: наверх. «Назад» и «вперёд»: на прежнее место (прокрутку возвращаем сами)
    // (при первой загрузке страницы положение возвращает сам браузер)
    if (!first.current) {
      window.scrollTo({ top: type === "POP" ? savedScroll(pathname) : 0, left: 0, behavior: "instant" } as ScrollToOptions);
    }
    first.current = false;
    // Страница проекта сама сообщит, когда её первый экран готов (см. ProjectPage); остальные страницы готовы сразу
    if (!pathname.startsWith("/project/")) notifyRouteCommitted();
  }, [pathname, type]);

  return null;
}
