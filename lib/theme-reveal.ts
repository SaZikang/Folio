/** A non-interactive DOM snapshot paints the new palette while the live app
 * remains clickable underneath. A new pointer action finishes the reveal. */
export function revealTheme(
  next: "light" | "dark",
  x: number,
  y: number,
  apply: () => void,
): () => void {
  const live = document.querySelector<HTMLElement>(".app");
  if (
    !live ||
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !Element.prototype.animate
  ) {
    apply();
    return () => {};
  }
  const root = document.documentElement,
    old = root.dataset.theme || "light";
  const vars = [
    "--bg",
    "--surface",
    "--text",
    "--muted",
    "--line",
    "--soft",
    "--accent",
    "--green",
    "--red",
    "--shadow",
    "--control-border",
  ];
  root.dataset.theme = next;
  const computed = getComputedStyle(root);
  const palette = Object.fromEntries(
    vars.map((name) => [name, computed.getPropertyValue(name)]),
  );
  root.dataset.theme = old;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  Object.assign(layer.style, {
    position: "fixed",
    inset: "0",
    zIndex: "2147483646",
    pointerEvents: "none",
    overflow: "hidden",
    background: palette["--bg"],
    color: palette["--text"],
    colorScheme: next,
  });
  for (const [name, value] of Object.entries(palette))
    layer.style.setProperty(name, value);
  const clone = live.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("script,dialog").forEach((el) => el.remove());
  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  Object.assign(clone.style, {
    position: "absolute",
    left: "0",
    top: `-${window.scrollY}px`,
    width: `${window.innerWidth}px`,
    margin: "0",
    color: palette["--text"],
  });
  layer.append(clone);
  document.body.append(layer);
  const radius = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y),
  );
  const animation = layer.animate(
    [
      { clipPath: `circle(0px at ${x}px ${y}px)` },
      { clipPath: `circle(${radius}px at ${x}px ${y}px)` },
    ],
    { duration: 450, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" },
  );
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    apply();
    animation.cancel();
    layer.remove();
  };
  void animation.finished.then(finish, () => {});
  return finish;
}
