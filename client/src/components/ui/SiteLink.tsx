import type { AnchorHTMLAttributes } from "react";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string };

/**
 * Ссылка без атрибута href: у браузера нет адреса, поэтому он не показывает
 * всплывающую подсказку «куда ведёт ссылка» внизу слева.
 * Сам переход выполняет initLinkNavigation (src/utils/linkNavigation.ts).
 * Работает с клавиатурой (Tab и Enter) и объявляется как ссылка для скринридеров.
 */
export function SiteLink({ href, target, rel: _rel, ...rest }: Props) {
  return <a role="link" tabIndex={0} data-href={href} data-target={target} {...rest} />;
}
