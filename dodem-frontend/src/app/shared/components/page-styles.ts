/** Shared component CSS for dashboard feature pages (cards, toolbars, form controls, buttons, tables). */
export const PAGE_CSS = `
:host{display:block;min-width:0}
.card{background:var(--dd-surface);border-radius:16px;box-shadow:var(--dd-shadow);padding:20px;min-width:0}
.card.flush{padding:0;overflow:hidden}
.card h3{font-size:16px;margin-bottom:12px}
.toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:16px}
.toolbar>*{min-width:0}
.toolbar dd-search-input{flex:1 1 220px}
.grow{flex:1 1 auto}
.fld{display:flex;flex-direction:column;gap:4px;min-width:0}
.fld>span,.fld>label{font-size:12px;font-weight:600;color:var(--dd-text-muted)}
.fld input,.fld select,.fld textarea,.inp{border:1px solid var(--dd-input-border);border-radius:10px;padding:0 12px;min-height:40px;font:inherit;background:var(--dd-surface);color:var(--dd-text);width:100%;min-width:0}
.fld textarea{padding:10px 12px;resize:vertical;min-height:90px}
.fld input:focus,.fld select:focus,.fld textarea:focus,.inp:focus{outline:2px solid var(--dd-primary-soft);border-color:var(--dd-primary)}
.fld .err{color:var(--dd-danger-text);font-size:12px;font-weight:500}
.fld input.bad,.fld textarea.bad{border-color:var(--dd-danger)}
.btn{border:0;border-radius:999px;padding:0 18px;min-height:40px;font-weight:600;background:var(--dd-primary-strong);color:#fff;display:inline-flex;align-items:center;gap:8px;justify-content:center;white-space:nowrap}
.btn:hover:not(:disabled){filter:brightness(.95)}
.btn:disabled{opacity:.55;cursor:default}
.btn.ghost{background:var(--dd-primary-soft);color:var(--dd-primary-text)}
.btn.navy{background:var(--dd-navy)}
.btn.danger{background:var(--dd-danger-soft);color:var(--dd-danger-text)}
.btn.plain{background:var(--dd-track);color:var(--dd-text)}
.icon-btn{border:0;background:transparent;color:var(--dd-text-muted);width:40px;height:40px;border-radius:50%;display:inline-grid;place-items:center}
.icon-btn:hover{background:var(--dd-track);color:var(--dd-text)}
.tbl-wrap{overflow-x:auto;max-width:100%}
table.tbl{width:100%;border-collapse:collapse;min-width:640px}
.tbl th{text-align:left;font-size:12px;color:var(--dd-text-muted);font-weight:600;padding:12px 16px;border-bottom:1px solid var(--dd-border);white-space:nowrap}
.tbl td{padding:12px 16px;border-bottom:1px solid var(--dd-border);vertical-align:middle}
.tbl tr.click{cursor:pointer}.tbl tr.click:hover td{background:var(--dd-surface-2)}
.tbl .num{text-align:right;white-space:nowrap}
.sub{color:var(--dd-text-muted);font-size:12px}
.muted{color:var(--dd-text-muted)}
.err-box{background:var(--dd-danger-soft);color:var(--dd-danger-text);border-radius:12px;padding:12px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between;margin-bottom:16px}
.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.cards-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin-bottom:16px}
.mcards{display:none}
@media (max-width:720px){
  .tbl-wrap.collapse{display:none}.mcards{display:grid;gap:10px;padding:12px}
  .mcard{border:1px solid var(--dd-border);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;background:var(--dd-surface);text-align:left;font:inherit;color:inherit;width:100%}
  .mcard .top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
  .toolbar .fld{flex:1 1 140px}
  .card{padding:16px}
}
`;
