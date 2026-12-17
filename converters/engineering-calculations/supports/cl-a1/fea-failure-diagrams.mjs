// Schematic only. Cyan arrows/dimensions, dashed coral = exaggerated deformation.
const path=(d,c='outline')=>`<path class="${c}" d="${d}"/>`;
const line=(x,y,X,Y,c='outline')=>path(`M${x} ${y}L${X} ${Y}`,c);
const circle=(x,y,r,c='outline')=>`<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
const text=(x,y,s)=>`<text x="${x}" y="${y}">${s}</text>`;
const arrow=(x,y,X,Y)=>{const a=Math.atan2(Y-y,X-x),l=6;return line(x,y,X,Y,'load')+line(X,Y,X-l*Math.cos(a-.48),Y-l*Math.sin(a-.48),'load')+line(X,Y,X-l*Math.cos(a+.48),Y-l*Math.sin(a+.48),'load');};
const ring=()=>circle(120,82,55)+circle(120,82,43);
const split=()=>path('M53 78 A67 67 0 0 1 187 78 M53 86 A67 67 0 0 0 187 86 M62 78 A58 58 0 0 1 178 78 M62 86 A58 58 0 0 0 178 86')+line(53,78,62,78)+line(53,86,62,86)+line(178,78,187,78)+line(178,86,187,86);
const bolt=()=>path('M42 70H66V76H42Z M42 88H66V94H42Z M49 60H59V103H49Z M174 70H198V76H174Z M174 88H198V94H174Z M181 60H191V103H181Z');
const fixed=()=>path('M34 40V140 M20 48L34 40 M20 64L34 56 M20 80L34 72 M20 96L34 88 M20 112L34 104 M20 128L34 120 M20 144L34 136');
export function failureDiagram(kind){let d='';switch(kind){
 case 'wall':d=ring()+circle(120,82,59,'deformed')+circle(120,82,47,'deformed')+arrow(120,82,120,39)+arrow(120,3,120,26)+arrow(202,82,176,82)+arrow(120,82,155,82)+text(127,47,'Rᵢ')+text(182,63,'pₒ')+text(128,75,'pᵢ')+text(192,125,'ΔR');break;
 case 'oval':d=ring()+`<ellipse class="deformed" cx="120" cy="82" rx="64" ry="43"/>`+arrow(120,4,120,27)+arrow(120,160,120,137)+text(139,17,'p(θ)')+text(188,82,'ΔD')+text(186,100,'possible');break;
 case 'ring':d=split()+path('M57 78 A63 63 0 0 1 183 78','deformed')+arrow(54,79,54,113)+arrow(186,79,186,113)+arrow(120,82,120,24)+text(31,125,'H')+text(187,125,'H')+text(127,38,'R')+text(193,47,'t');break;
 case 'bolt':d=ring()+split()+bolt()+arrow(54,45,54,69)+arrow(54,119,54,95)+arrow(186,45,186,69)+arrow(186,119,186,95)+path('M46 57H62 M46 105H62 M178 57H194 M178 105H194','deformed')+text(15,41,'ΔL')+text(190,41,'ΔR')+text(8,120,'F');break;
 case 'gap':d=ring()+split()+arrow(120,2,120,16)+arrow(120,82,120,26)+path('M62 78 Q72 21 120 20 Q168 21 178 78','deformed')+text(132,20,'g')+text(184,70,'p')+text(180,110,'open');break;
 case 'ear':d=path('M18 20Q53 78 100 78H208V88H100Q50 88 18 34 M18 140Q53 96 100 96H208V106H100Q50 106 18 154')+path('M100 78Q155 83 208 96 M100 106Q155 101 208 88','deformed')+path('M164 64H176V121H164Z M156 64H184V70H156Z M156 115H184V121H156Z')+arrow(170,40,170,62)+arrow(170,143,170,123)+text(184,42,'F')+text(91,64,'root')+text(194,128,'g');break;
 case 'slip':d=ring()+split()+path('M81 41A56 56 0 0 1 164 45','load')+arrow(155,37,164,45)+path('M86 124A55 55 0 0 0 165 115','load')+arrow(95,132,86,124)+line(120,82,120,39)+path('M120 82L135 41','deformed')+text(141,72,'φ')+text(176,48,'q')+text(15,123,'μN');break;
 case 'axial':d=path('M38 48H222V120H38Z M38 62H222V106H38Z')+path('M82 48V120 M178 48V120')+arrow(104,84,165,84)+arrow(104,35,153,35)+arrow(153,133,104,133)+path('M38 62Q132 66 222 62 M38 106Q132 110 222 106','deformed')+text(110,76,'w, Fz')+text(94,25,'qz')+text(94,150,'reaction')+text(40,16,'anti-plane shear');break;
 case 'reversal':d=line(32,83,214,83)+line(120,146,120,17)+path('M120 83L164 35Q192 29 190 51L106 131Q72 143 63 112L138 45','deformed')+arrow(142,59,164,35)+arrow(138,100,106,131)+text(222,87,'φ')+text(125,17,'M')+text(31,155,'schematic history');break;
 case 'torque':d=ring()+split()+path('M120 12 A70 70 0 0 1 190 82','load')+arrow(188,70,190,82)+path('M120 135 A53 53 0 0 1 67 82','load')+arrow(69,94,67,82)+line(120,82,170,82)+path('M120 82L170 71','deformed')+text(155,15,'Mdrive')+text(9,136,'Minterface')+text(141,77,'R');break;
 case 'hole':d=fixed()+path('M34 40H216V140H34Z')+circle(135,90,25)+path('M34 40L216 44M34 140L216 144','deformed')+arrow(135,90,159,90)+arrow(135,90,152,73)+arrow(135,90,152,107)+arrow(216,90,249,90)+text(165,67,'pₕ')+text(100,62,'rₕ')+text(220,80,'Fx')+text(61,156,'net ligament');break;
 case 'gusset':d=fixed()+path('M34 42L214 70V108L34 136Z')+path('M34 42Q124 64 214 98 M34 136Q124 142 214 136','deformed')+arrow(214,30,214,68)+text(220,27,'Fy')+text(91,151,'L')+text(217,98,'hₜ');break;
 case 'beam':d=fixed()+path('M34 68H204V96H34Z')+path('M34 68Q115 70 204 102 M34 96Q115 98 204 130','deformed')+arrow(204,26,204,65)+arrow(213,83,237,83)+text(183,23,'Fy')+text(212,73,'Fx')+text(105,116,'L')+text(207,137,'δ');break;
 case 'weld':d=path('M26 116H215V135H26Z M54 28H81V116H54Z M81 116L120 116L81 77Z')+line(81,116,100.5,96.5,'load')+path('M54 28Q79 40 81 116','deformed')+arrow(67,5,67,25)+text(105,95,'a')+text(91,28,'F')+text(132,113,'toe')+text(29,153,'actual fillet not meshed');break;
 default:d=fixed()+path('M34 43H204V137H34Z')+Array.from({length:5},(_,i)=>line(34+i*34,43,34+i*34,137)).join('')+Array.from({length:4},(_,i)=>line(34,43+i*31,204,43+i*31)).join('')+path('M34 43Q115 46 204 58 M34 137Q115 140 204 152','deformed')+arrow(204,10,204,40)+text(142,24,'refine')+text(36,154,'fixed root');}
 return `<svg viewBox="0 0 260 166" role="img" aria-label="${kind} failure mechanism schematic, exaggerated deformation">${d}</svg>`;
}
