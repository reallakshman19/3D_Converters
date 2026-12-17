// Original schematics, not predictions. All physical dimensions are displayed separately from entered state.
const p=(d,c='outline')=>`<path class="${c}" d="${d}"/>`,line=(x,y,X,Y,c='outline')=>p(`M${x} ${y}L${X} ${Y}`,c),rect=(x,y,w,h,c='outline')=>`<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`,circle=(x,y,r,c='outline')=>`<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`,txt=(x,y,t,c='dimension')=>`<text class="${c}" x="${x}" y="${y}">${t}</text>`;
const a=(x,y,X,Y)=>{const q=Math.atan2(Y-y,X-x);return line(x,y,X,Y,'load')+line(X,Y,X-8*Math.cos(q-.5),Y-8*Math.sin(q-.5),'load')+line(X,Y,X-8*Math.cos(q+.5),Y-8*Math.sin(q+.5),'load')};
const bolt=(x,y)=>rect(x-4,y-18,8,36)+rect(x-10,y-22,20,5)+rect(x-10,y+17,20,5);
const ring=()=>circle(150,83,52)+circle(150,83,44)+p('M84 76H103M197 76H216M84 90H103M197 90H216')+bolt(90,83)+bolt(210,83)+p('M125 130V151H175V130M105 151H195V158H105Z')+line(150,22,150,140,'axis')+line(95,83,205,83,'axis');
const foot=()=>rect(45,142,215,12)+p('M100 142V47H122V142M122 142L195 142L122 65Z')+line(35,158,270,158,'axis');
const cases={
 bolt:ring()+a(90,55,90,28)+a(90,110,90,137)+a(210,55,210,28)+a(210,110,210,137)+line(79,58,79,111,'deform')+txt(27,79,'ΔL')+txt(62,23,'Fᵦ')+txt(220,23,'Fᵦ'),
 membrane:ring()+circle(150,83,57,'deform')+a(150,30,190,48)+a(150,30,110,48)+a(150,83,184,56)+txt(164,70,'R')+txt(215,60,'H')+txt(220,128,'b × t'),
 ear:p('M38 25Q68 63 98 73H236V87H102Q62 79 38 38M38 139Q68 100 98 95H236V109H102Q62 105 38 151')+bolt(207,91)+p('M38 25Q68 63 98 73Q170 73 236 92M38 139Q68 100 98 109Q170 109 236 92','deform')+a(207,47,207,69)+a(207,139,207,116)+txt(139,48,'e')+txt(248,84,'t')+txt(20,165,'Local ear flexure / prying'),
 pipe:ring()+`<ellipse class="deform" cx="150" cy="83" rx="47" ry="38"/>`+a(150,13,150,31)+a(150,154,150,135)+a(70,83,98,83)+a(230,83,202,83)+txt(163,20,'p(θ)')+txt(215,145,'ΔD'),
 slip:ring()+a(150,83,150,47)+p('M193 41A61 61 0 0 1 211 91','load')+a(213,73,211,91)+circle(150,83,7,'load')+circle(150,83,2,'load')+txt(162,101,'Fₓ out of plane')+txt(226,55,'Mₓ')+p('M108 52A52 52 0 0 1 125 37M175 129A52 52 0 0 1 190 116','deform')+txt(18,167,'Interface traction acts at the pipe / band surface.'),
 web:foot()+a(110,10,110,45)+a(46,48,96,48)+p('M100 142Q106 91 131 47M122 142Q128 91 153 47','deform')+txt(124,18,'Fz')+txt(25,42,'Fy')+txt(158,64,'δ'),
 section:rect(65,35,120,15)+rect(65,115,120,15)+rect(119,50,12,65)+line(45,83,200,83,'axis')+line(125,19,125,150,'axis')+p('M220 35V130M220 83L265 35V83ZM220 83L190 130V83Z','deform')+txt(265,28,'σ')+txt(132,23,'y')+txt(196,78,'x')+txt(37,80,'h'),
 weld:foot()+p('M122 142H195M100 142H65','deform')+p('M210 20V78H268M210 78L242 46V78Z')+line(242,78,226,62,'dimension')+txt(247,59,'a')+a(111,10,111,45)+txt(124,17,'F')+txt(201,99,'Throat a'),
 buckling:rect(121,25,30,117)+line(90,25,180,25)+line(90,142,180,142)+p('M136 25Q215 83 136 142','deform')+a(136,4,136,23)+a(136,163,136,144)+txt(171,82,'Lₑ')+txt(214,89,'δ'),
 ligament:rect(43,33,214,100)+circle(191,83,20)+a(191,83,247,83)+p('M211 63L257 63M211 103L257 103M191 33V63M191 103V133','deform')+txt(171,24,'dₕ')+txt(233,55,'e')+txt(35,153,'Net section / bearing / edge tear-out')
};
export function mechanismDiagram(id,title){return `<svg viewBox="0 0 300 175" role="img" aria-label="${title}; schematic exaggerated deformation, not a solved displacement"><g>${cases[id]}</g></svg>`;}
