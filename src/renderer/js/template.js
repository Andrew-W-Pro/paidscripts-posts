// Tiny Handlebars-style template engine.
//   {{path}}                      value (arrays are joined with ", ")
//   {{#if path}} … {{else}} … {{/if}}
//   {{#unless path}} … {{/unless}}
//   {{#each path}} … {{name}} {{this}} {{@index}} … {{/each}}
// A block tag alone on its own line removes that whole line, so templates can
// be written one tag per line without leaving blank gaps.
window.AIR = window.AIR || {};
(function (AIR) {
  function lookup(scopes, path) {
    path = path.trim();
    if (path === 'this' || path === '.') return scopes[0];
    for (const scope of scopes) {
      if (path.startsWith('@')) { if (scope && path in scope) return scope[path]; continue; }
      const parts = path.replace(/^this\./, '').split('.');
      let v = scope;
      let ok = true;
      for (const p of parts) {
        if (v != null && typeof v === 'object' && p in v) v = v[p];
        else { ok = false; break; }
      }
      if (ok) return v;
    }
    return undefined;
  }
  const truthy = (v) => (Array.isArray(v) ? v.length > 0 : !!v);
  const show = (v) => (v == null ? '' : Array.isArray(v) ? v.join(', ') : String(v));

  function parse2(src) {
    src = src.replace(/^[ \t]*(\{\{(?:#|\/|else)[^}]*\}\})[ \t]*\r?\n/gm, '$1');
    const re = /\{\{\s*(#if|#unless|#each|\/if|\/unless|\/each|else)?\s*([^}]*?)\s*\}\}/g;
    const root = { type: 'root', children: [] };
    const stack = [{ node: root, list: root.children }];
    let last = 0, m;
    const top = () => stack[stack.length - 1];
    while ((m = re.exec(src))) {
      if (m.index > last) top().list.push({ type: 'text', value: src.slice(last, m.index) });
      last = re.lastIndex;
      const kw = m[1], arg = m[2];
      if (kw === '#if' || kw === '#unless' || kw === '#each') {
        const node = { type: kw.slice(1), arg, children: [], elseChildren: [] };
        top().list.push(node);
        stack.push({ node, list: node.children });
      } else if (kw === 'else') {
        if (stack.length > 1) top().list = top().node.elseChildren;
      } else if (kw && kw.startsWith('/')) {
        if (stack.length > 1) stack.pop();
      } else {
        top().list.push({ type: 'var', arg });
      }
    }
    if (last < src.length) top().list.push({ type: 'text', value: src.slice(last) });
    return root;
  }

  function run(nodes, scopes) {
    let out = '';
    for (const n of nodes) {
      if (n.type === 'text') out += n.value;
      else if (n.type === 'var') out += show(lookup(scopes, n.arg));
      else if (n.type === 'if') out += truthy(lookup(scopes, n.arg)) ? run(n.children, scopes) : run(n.elseChildren, scopes);
      else if (n.type === 'unless') out += !truthy(lookup(scopes, n.arg)) ? run(n.children, scopes) : run(n.elseChildren, scopes);
      else if (n.type === 'each') {
        const list = lookup(scopes, n.arg);
        if (Array.isArray(list) && list.length) {
          list.forEach((item, i) => {
            const meta = { '@index': i, '@number': i + 1, '@first': i === 0, '@last': i === list.length - 1 };
            out += run(n.children, [item, meta, ...scopes]);
          });
        } else out += run(n.elseChildren, scopes);
      }
    }
    return out;
  }

  const cache = new Map();
  AIR.renderTemplate = function (tpl, data) {
    let tree = cache.get(tpl);
    if (!tree) { tree = parse2(String(tpl || '')); cache.set(tpl, tree); if (cache.size > 50) cache.delete(cache.keys().next().value); }
    return run(tree.children, [data]);
  };
  AIR.tidyMarkdown = (s) => String(s || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
})(window.AIR);
