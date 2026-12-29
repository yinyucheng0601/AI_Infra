
// Local, self-contained bundle. Edit styles above or the readable app source above.
(() => {
 const resources = JSON.parse(document.getElementById('atlas-bundled-resources').textContent);
 const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
 const makeURL = (value,type) => URL.createObjectURL(new Blob([decode(value)],{type}));
 window.ATLAS_LOCAL_ASSETS = {};
 for (const [name,[mime,data]] of Object.entries(resources.assets)) window.ATLAS_LOCAL_ASSETS[name] = makeURL(data,mime);
 const imports = {};
 for (const [name,data] of Object.entries(resources.modules)) imports[name] = makeURL(data,'text/javascript');
 imports.three = imports['atlas/three.module.js'];
 const map = document.createElement('script');map.type = 'importmap';map.textContent = JSON.stringify({imports});document.head.appendChild(map);
 const app = document.createElement('script');app.type = 'module';app.textContent = document.getElementById('atlas-app-source').textContent;document.body.appendChild(app);
})();
