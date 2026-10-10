// One-off presentation migration. Only JSX class attributes/table elements are edited.
import ts from 'typescript'
import {readFileSync,writeFileSync} from 'node:fs'
const map={'btn':'cb-button','btn-red':'cb-button-primary','btn-dark':'cb-button-secondary','btn-ghost':'cb-button-ghost','admin-card':'cb-panel','admin-card-head':'cb-panel-head','admin-edit-grid':'cb-form-grid','admin-detail-grid':'cb-detail-grid','admin-vehicle-form':'cb-form','admin-payment-form':'cb-form','admin-toolbar':'cb-toolbar','admin-search':'cb-search','admin-filter':'cb-filter','admin-count':'cb-count','admin-row-button':'cb-row-action','admin-text-link':'cb-text-link','admin-hint':'cb-help','admin-empty':'cb-empty-screen','admin-eyebrow':'cb-eyebrow','admin-note':'cb-note','admin-table-wrap':'cb-data-wrap','admin-stats':'cb-summary-grid','admin-stat':'cb-summary-stat','admin-actions':'cb-actions','admin-vehicle-actions':'cb-actions','admin-vehicle-checkbox':'cb-checkline','admin-vehicle-full':'cb-full','admin-detail':'cb-detail','admin-team-actions':'cb-inline','admin-team-link':'cb-panel-link','cms-grid':'cb-form-grid','cms-field':'cb-control','cms-subitem':'cb-subpanel','cms-inline':'cb-inline','cms-check':'cb-checkline','cms-upload':'cb-upload','cms-localized':'cb-localized','cms-history':'cb-timeline','cms-tabs':'cb-section-tabs','cms-savebar':'cb-savebar','cms-stack':'cb-stack','cms-copy-list':'cb-copy-list','cms-image-field':'cb-image-field','cms-tier':'cb-tier','cms-danger':'cb-danger-link','cms-card':'cb-content-card','cms-item':'cb-content-item','cms-caution':'cb-caution','agency-signature-canvas':'cb-signature-canvas','operation-fieldset':'cb-fieldset','operation-files':'cb-files','operation-module-links':'cb-module-grid','operation-alert':'cb-operational-alert','operation-alert-copy':'cb-alert-description','operation-alert-action':'cb-alert-cta','operation-summary':'cb-summary-grid','admin-planning-controls':'cb-planning-controls','admin-planning-days':'cb-planning-days','admin-planning-day':'cb-planning-day','admin-planning-type':'cb-planning-type'}
for(const spec of process.argv.slice(2)){
 const [path,from,to]=spec.split(':');let source=readFileSync(path,'utf8')
 const begin=from?source.indexOf(from):0,end=to?source.indexOf(to,begin+from.length):source.length
 if(begin<0||end<0)throw Error('Unknown range '+spec)
 const file=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),edits=[];let tables=false
 function visit(node){
  if(node.getStart(file)>=begin&&node.end<=end){
   if(ts.isJsxAttribute(node)&&node.name.getText(file)==='className'&&node.initializer){
    const raw=node.initializer.getText(file);let changed=raw.replace(/\b[a-z]+(?:-[a-z]+)+\b|\bbtn\b/g,word=>map[word]??word)
    const opening=node.parent.parent,parent=opening.parent
    if(ts.isStringLiteral(node.initializer)&&ts.isJsxOpeningElement(opening)&&opening.tagName.getText(file)==='button'&&ts.isJsxElement(parent)){
     const label=parent.children.map(child=>child.getText(file)).join('').trim(),extra=label.startsWith('Approuver')?'cb-approve':label.startsWith('Refuser')||label.startsWith('Rejeter')?'cb-refuse':''
     if(extra&&!changed.includes(extra))changed=changed.slice(0,-1)+' '+extra+changed.slice(-1)
    }
    if(raw!==changed)edits.push({start:node.initializer.getStart(file),end:node.initializer.end,value:changed})
   }
   if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(file)==='table'&&node.openingElement.attributes.getText(file).includes('admin-table')){
    tables=true;edits.push({start:node.openingElement.getStart(file),end:node.openingElement.end,value:'<DataTable>'},{start:node.closingElement.getStart(file),end:node.closingElement.end,value:'</DataTable>'})
   }
   if(ts.isJsxOpeningElement(node)&&node.tagName.getText(file)==='form'&&!node.attributes.properties.some(p=>ts.isJsxAttribute(p)&&p.name.getText(file)==='className'))edits.push({start:node.end-1,end:node.end-1,value:' className="cb-form"'})
  }
  ts.forEachChild(node,visit)
 }
 visit(file)
 // Drop attribute edits inside replaced table openings.
 const applied=edits.filter(e=>!edits.some(other=>other!==e&&other.start<e.start&&other.end>=e.end))
 for(const edit of applied.sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+edit.value+source.slice(edit.end)
 if(tables&&!source.includes("import {DataTable}"))source=source.replace("'use client'","'use client'\nimport {DataTable} from './carbone/data-table'")
 writeFileSync(path,source);console.log(path+': '+applied.length+' presentation edits')
}
