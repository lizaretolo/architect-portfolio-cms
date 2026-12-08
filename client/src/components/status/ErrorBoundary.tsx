import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useLanguage } from "../../hooks/useLanguage";
import { hideLoader } from "../../site/loader";
import { notifyRouteCommitted } from "../../utils/navigation";
import { StatusPage } from "./StatusPage";

function CrashScreen() {
  const { lang } = useLanguage();
  // Если сбой случился во время перехода, анимация не должна ждать страницу, которой не будет
  useEffect(() => notifyRouteCommitted(), []);
  return (
    <main>
      <StatusPage kind="crash" lang={lang} />
    </main>
  );
}

interface Props {
  path: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
  path: string;
}

/**
 * Сбой при отрисовке или не загрузился код страницы (например, после выкладки новой версии):
 * вместо белого листа — страница «Что-то пошло не так» с кнопкой «Обновить». Переход на другой адрес сбрасывает ошибку.
 */
class Boundary extends Component<Props, State> {
  state: State = { error: null, path: this.props.path };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.path !== state.path ? { error: null, path: props.path } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    hideLoader();
  }

  render() {
    return this.state.error ? <CrashScreen /> : this.props.children;
  }
}

export function ErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary path={pathname}>{children}</Boundary>;
}
