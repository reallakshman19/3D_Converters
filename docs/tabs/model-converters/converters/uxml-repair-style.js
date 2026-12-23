export const repairStyle = `
.uxml-repair { box-sizing:border-box; width:min(1060px,calc(100vw - 32px)); max-height:calc(100vh - 32px);
 padding:0; border:1px solid #8493a555; border-radius:12px; color:CanvasText; background:Canvas;
 font:14px/1.45 system-ui,sans-serif; box-shadow:0 16px 65px #0005; }
.uxml-repair::backdrop { background:#101827a8; }
.uxml-repair * { box-sizing:border-box; }
.uxml-repair header,.uxml-repair footer { padding:16px 22px; display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.uxml-repair header { border-bottom:1px solid #8493a544; }
.uxml-repair h2,.uxml-repair h3,.uxml-repair p { margin:0; }
.uxml-repair h2 { font-size:20px; }
.uxml-repair h3 { font-size:15px; margin-bottom:8px; }
.uxml-repair .repair-body { padding:16px 22px; display:grid; gap:16px; overflow:auto; max-height:calc(100vh - 202px); }
.uxml-repair .repair-summary { display:grid; grid-template-columns:repeat(4,minmax(100px,1fr)); gap:10px; }
.uxml-repair .repair-stat { padding:10px 12px; border:1px solid #8493a550; border-radius:8px; }
.uxml-repair .repair-stat strong { font-size:23px; display:block; font-variant-numeric:tabular-nums; }
.uxml-repair .repair-muted { opacity:.76; font-size:12px; }
.uxml-repair .repair-note { background:#bb800018; border:1px solid #b6783280; border-radius:7px; padding:10px 12px; }
.uxml-repair .repair-tools { display:flex; flex-wrap:wrap; align-items:center; gap:10px; }
.uxml-repair input[type=number] { border:1px solid #8493a580; border-radius:6px; background:Canvas; color:CanvasText; width:94px; padding:7px; }
.uxml-repair input[type=checkbox] { accent-color:#1691d4; width:16px; height:16px; }
.uxml-repair button { cursor:pointer; border:1px solid #8493a580; border-radius:6px; color:CanvasText; background:Canvas; padding:8px 13px; font:inherit; }
.uxml-repair button:disabled { cursor:not-allowed; opacity:.42; }
.uxml-repair .repair-primary { background:#1767a6; border-color:#1767a6; color:white; font-weight:600; }
.uxml-repair .repair-table-wrap { border:1px solid #8493a550; border-radius:8px; overflow:auto; max-height:270px; }
.uxml-repair table { width:100%; border-collapse:collapse; font-size:13px; }
.uxml-repair th,.uxml-repair td { padding:9px 10px; text-align:left; border-bottom:1px solid #8493a535; vertical-align:top; }
.uxml-repair th { background:Canvas; position:sticky; top:0; z-index:1; white-space:nowrap; }
.uxml-repair td:nth-child(3) { font-variant-numeric:tabular-nums; white-space:nowrap; }
.uxml-repair footer { border-top:1px solid #8493a544; justify-content:flex-end; }
.uxml-repair .repair-flex { flex:1; }
.uxml-repair .repair-error { color:#c65d20; font-weight:600; }
.uxml-repair .repair-eligible { font-weight:600; color:#198060; }
.uxml-repair .repair-preview { border:1px solid #8493a550; border-radius:8px; padding:12px; }
.uxml-repair .repair-preview ul { margin:8px 0 0; padding-left:20px; max-height:155px; overflow:auto; }
.uxml-repair .repair-preview li { margin:4px 0; }
@media(prefers-color-scheme:dark){.uxml-repair .repair-eligible{color:#61d3aa}.uxml-repair .repair-error{color:#ffb273}}
@media(max-width:620px){.uxml-repair .repair-summary{grid-template-columns:repeat(2,1fr)}.uxml-repair header,.uxml-repair footer,.uxml-repair .repair-body{padding:12px}.uxml-repair .repair-body{max-height:calc(100vh - 270px)}}
`;
