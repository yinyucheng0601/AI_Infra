(() => {
  const data = window.comparisonData;
  const views = [0,1].map(() => ({inspector:null, current:null}));
  const edges = new Map();
  const absences = new Map();
  let selected;
  const status = document.querySelector('#status');

  function element(tag, text, className) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function glyph(endpoint, glyphId) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');
    if (endpoint.cache) {
      svg.setAttribute('viewBox','0 0 90 46');
      svg.innerHTML = PtoTensorRoleGlyph.render({variant:'kv-cache',id:glyphId,label:'',metadata:'',color:'#AED3F8',width:90,height:46});
    } else if (endpoint.residual) {
      svg.setAttribute('viewBox','0 0 30 30');
      svg.innerHTML = PtoOpGlyph.renderResidual({variant:endpoint.residual,cx:15,cy:15,diameter:28});
    } else {
      return null;
    }
    return svg;
  }

  function endpointLabel(endpoint, uniqueId) {
    const label = element('span','', 'endpoint');
    label.dataset.nodeId = endpoint.id;
    const icon = glyph(endpoint, uniqueId);
    if (icon) label.append(icon);
    label.append(element('span',endpoint.label + (endpoint.id.startsWith('v41/layer/20/') ? ' · L20' : '')));
    return label;
  }

  function makeEdge(relation, edge, side) {
    const button = element('button','', 'edge');
    button.type = 'button';
    button.dataset.edge = edge.id;
    button.dataset.role = relation.id;
    button.dataset.side = String(side);
    button.dataset.tip = '定位同角色关系';
    button.setAttribute('aria-pressed','false');
    button.setAttribute('aria-label',data.sides[side].name + ' · ' + relation.name);
    const prefix = relation.id+'-'+side;
    button.append(endpointLabel(edge.endpoints[0],prefix+'-source'));
    const arrow = element('span','', 'arrow');
    arrow.setAttribute('aria-hidden','true');
    arrow.innerHTML = '<svg viewBox="0 0 60 23"><path d="M1 17H58m-6-5 6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.25"/></svg>';
    const label = document.createElementNS('http://www.w3.org/2000/svg','text');
    label.setAttribute('x','30');
    label.setAttribute('y','10');
    label.setAttribute('text-anchor','middle');
    label.textContent = edge.kind === 'residual' ? '残差' : edge.kind === 'state' ? '状态' : '激活';
    arrow.firstElementChild.append(label);
    button.append(arrow,endpointLabel(edge.endpoints[1],prefix+'-target'));
    button.onclick = () => select(relation,side,true);
    return button;
  }

  function codeView(evidence) {
    const group = element('details','', 'source');
    group.append(element('summary',evidence.path+' · '+evidence.start+'–'+evidence.end));
    group.append(element('p',evidence.symbol));
    const code = element('pre');
    for (const [offset,line] of evidence.lines.entries()) {
      const row = element('span');
      row.dataset.line = evidence.start+offset;
      row.append(element('span',String(evidence.start+offset),'offset'),document.createTextNode(line+'\n'));
      code.append(row);
    }
    group.append(code);
    return group;
  }

  function updateInspector(side, relation) {
    const view = views[side];
    const edge = relation.sides[side];
    view.current = edge;
    view.title.textContent = data.sides[side].layer+' · '+relation.name;
    view.open.hidden = !edge;
    view.close.hidden = true;
    view.content.replaceChildren();
    if (!edge) view.content.append(element('p','此侧没有配对关系。'));
  }

  function select(relation, side, move) {
    selected = relation;
    for (const [key, pair] of edges) {
      pair.forEach((button, i) => {
        if (!button) return;
        button.setAttribute('aria-pressed',String(key===relation.id));
        button.toggleAttribute('data-active-origin',key===relation.id && side===i);
      });
    }
    for (const [key, node] of absences) node.toggleAttribute('data-located',key===relation.id);
    status.textContent = relation.name + ' · ' + relation.description;
    views.forEach((_,i) => updateInspector(i,relation));
    if (move) {
      const peer = edges.get(relation.id)[1-side] || absences.get(relation.id);
      peer?.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }

  for (const [index,side] of data.sides.entries()) {
    const header = element('section','', 'lane-title');
    const heading = element('h2',side.name);
    heading.append(element('strong',side.layer));
    header.append(heading,element('p',side.variant));
    document.querySelector('#headings').append(header);
    const inspector = element('section','', 'evidence');
    inspector.dataset.inspector = String(index);
    const bar = element('div','', 'evidence-bar');
    const title = element('h3');
    const open = element('button','查看源码');
    const close = element('button','收起源码');
    open.dataset.tip = '打开此侧关系源码';
    close.dataset.tip = '返回此侧关系';
    const content = element('div');
    bar.append(title,open,close);
    inspector.append(bar,content);
    document.querySelector('#inspectors').append(inspector);
    Object.assign(views[index],{inspector,title,open,close,content});
    open.onclick = () => {
      const evidence = views[index].current.refs.map(codeView);
      evidence[0].open = true;
      content.replaceChildren(...evidence);
      open.hidden = true;
      close.hidden = false;
      evidence[0].querySelector('summary').focus();
    };
    close.onclick = () => {
      content.replaceChildren();
      close.hidden = true;
      open.hidden = false;
      edges.get(selected.id)[index]?.focus({preventScroll:true});
    };
  }

  for (const relation of data.relations) {
    const row = element('section','', 'relation paired');
    row.dataset.row = relation.id;
    row.toggleAttribute('data-single',relation.sides.includes(null));
    const caption = element('div','', 'row-label');
    caption.append(element('h3',relation.name),element('small',relation.description));
    row.append(caption);
    const pair = relation.sides.map((edge,side) => {
      if (edge) {
        const button = makeEdge(relation,edge,side);
        row.append(button);
        return button;
      }
      const absence = element('div','', 'absent');
      absence.append(element('span','—','dash'),element('span',data.sides[side].layer+' 无对应关系'));
      absences.set(relation.id,absence);
      row.append(absence);
      return null;
    });
    edges.set(relation.id,pair);
    document.querySelector('#relations').append(row);
  }

  document.querySelector('#theme').onclick = () => {
    const html = document.documentElement;
    html.dataset.theme = html.dataset.theme === 'light' ? 'dark' : 'light';
  };
  select(data.relations[0],0,false);
})();
