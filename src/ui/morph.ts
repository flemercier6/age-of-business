/**
 * Aligne `shown` sur `next` en ne touchant que ce qui a changé. Un menu suit ainsi la partie sans que
 * disparaisse sous le doigt le bouton qu'on presse ou le curseur qu'on fait glisser.
 */
export function morph(shown: Element, next: Element): void {
  for (const { name } of [...shown.attributes]) if (!next.hasAttribute(name)) shown.removeAttribute(name);
  for (const { name, value } of next.attributes) if (shown.getAttribute(name) !== value) shown.setAttribute(name, value);

  const old = [...shown.childNodes];
  const fresh = [...next.childNodes];
  fresh.forEach((node, i) => {
    const was = old[i];
    if (!was) shown.append(node);
    else if (was instanceof Element && node instanceof Element && was.tagName === node.tagName) morph(was, node);
    else if (!was.isEqualNode(node)) was.replaceWith(node);
  });
  old.slice(fresh.length).forEach((node) => node.remove());
}
