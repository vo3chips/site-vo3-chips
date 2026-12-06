/* Individual certificates: generated locally, with no form, storage or upload. */
(() => {
  'use strict';
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.º°]/g, '').trim();
  const get = (headers, row, aliases) => {
    const i = headers.findIndex(h => aliases.includes(normalize(h)));
    return i < 0 ? '' : String(row[i] ?? '').trim();
  };
  const present = value => value && !/^[-–—]+$/.test(value);
  function details(headers, row) {
    return {
      name: get(headers, row, ['atleta', 'nome']),
      number: get(headers, row, ['n', 'num', 'numero', 'no']),
      distance: get(headers, row, ['mod', 'modalidade', 'distancia']),
      sex: get(headers, row, ['sexo']),
      time: get(headers, row, ['tempo', 't bruto', 'tempo bruto']),
      net: get(headers, row, ['t liquido', 'tempo liquido']),
      pace: get(headers, row, ['ritmo', 'pace']),
      rank: get(headers, row, ['col', 'colocacao']),
      age: get(headers, row, ['f etaria', 'faixa etaria']),
      ageRank: get(headers, row, ['c fx', 'col faixa', 'categoria faixa']),
      category: get(headers, row, ['cat', 'categoria']),
      categoryRank: get(headers, row, ['c cat', 'col cat']),
      status: get(headers, row, ['status', 'situacao'])
    };
  }
  function eligible(headers, row) {
    const d = details(headers, row);
    return !!(present(d.name) && [d.time, d.net].some(t => /\d+:\d{2}/.test(t)) && !/^(dnf|dns|dsq|dq|desclassificado|nao concluiu|nao largou)/.test(normalize(d.status)));
  }
  let libraryPromise;
  function library() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (!libraryPromise) libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'assets/vendor/pdf-lib-1.17.1.min.js';
      script.onload = () => window.PDFLib ? resolve(window.PDFLib) : reject(Error('Biblioteca indisponível.'));
      script.onerror = () => { script.remove(); reject(Error('Falha no carregamento.')); };
      document.head.append(script);
    }).catch(error => { libraryPromise = null; throw error; });
    return libraryPromise;
  }
  async function generate(race, headers, row) {
    if (!eligible(headers, row)) throw Error('Resultado sem tempo disponível para certificado.');
    const { PDFDocument, StandardFonts, rgb } = await library();
    const d = details(headers, row);
    const doc = await PDFDocument.create();
    const page = doc.addPage([841.89, 595.28]);
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    // Keep accents supported by the embedded standard font; replace unsupported symbols.
    const clean = value => Array.from(String(value ?? '').replace(/[\r\n\t]/g, ' ')).map(char => {
      try { regular.encodeText(char); return char; } catch { return ' '; }
    }).join('').replace(/\s+/g, ' ').trim();
    const ink = rgb(.09,.12,.12), green = rgb(.21,.43,.22), muted = rgb(.36,.40,.39);
    const draw = (value, x, y, size=12, font=regular, color=ink) => page.drawText(clean(value), {x,y,size,font,color});
    function fitted(value, x, y, maxWidth, initial, minimum=10, font=bold) {
      const text = clean(value); let size = initial;
      while (font.widthOfTextAtSize(text,size)>maxWidth && size>minimum) size-=.5;
      if (font.widthOfTextAtSize(text,size)<=maxWidth) { draw(text,x,y,size,font); return; }
      const words=text.split(' '); const lines=[''];
      for (const word of words) {
        const i=lines.length-1, next=(lines[i]+' '+word).trim();
        if (font.widthOfTextAtSize(next,size)<=maxWidth) lines[i]=next;
        else if (!lines[i]) throw Error('Texto muito longo para o certificado.');
        else lines.push(word);
      }
      if (lines.length>2) throw Error('Texto muito longo para o certificado.');
      lines.forEach((line,i)=>draw(line,x,y-i*(size+5),size,font));
    }
    page.drawRectangle({x:0,y:0,width:18,height:595.28,color:green});
    page.drawRectangle({x:18,y:0,width:823.89,height:12,color:rgb(.88,.93,.87)});
    draw('SEU TEMPO. SEU RESULTADO.',54,535,11,bold,green);
    const logoResponse = await fetch('assets/logo-vo3-chips.png');
    if (!logoResponse.ok) throw Error('Não foi possível carregar a marca.');
    const logo = await doc.embedPng(await logoResponse.arrayBuffer());
    page.drawImage(logo,{x:645,y:465,width:140,height:140*logo.height/logo.width});
    draw('CERTIFICADO',54,483,34,bold);
    draw('DE PARTICIPAÇÃO',55,457,16,regular,muted);
    draw('Certificamos a participação de',55,414,12,regular,muted);
    fitted(d.name,54,379,730,28,18);
    draw('na prova',55,328,12,regular,muted);
    fitted(race.name,54,299,730,22,15);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(race.date || '') ? race.date.split('-').reverse().join('/') : '';
    draw([date,[race.city,race.state].filter(Boolean).join(' - ')].filter(Boolean).join('  |  '),55,253,12,regular,muted);
    page.drawRectangle({x:54,y:154,width:733,height:75,color:rgb(.95,.96,.94)});
    const distance = present(d.distance) ? d.distance.replace(/^(\d+(?:[.,]\d+)?)K$/i,'$1 km') : (race.distances || []).join(' / ');
    const metrics=[['DISTÂNCIA',distance],['NÚMERO',d.number],['TEMPO BRUTO',d.time],['TEMPO LÍQUIDO',d.net],['RITMO',d.pace]];
    metrics.forEach(([label,value],i)=>{
      const x=68+i*145;
      draw(label,x,207,9,bold,muted);
      fitted(present(value)?value:'—',x,178,130,18,10);
    });
    const placement = value => /^\d+$/.test(value) ? value+'º' : value;
    const groups=[];
    if (present(d.sex)) groups.push('Sexo: '+d.sex);
    if (present(d.rank)) groups.push('Colocação geral no sexo: '+placement(d.rank));
    draw(groups.join('   |   '),55,129,11);
    const classifications=[];
    if(present(d.age)) classifications.push('Faixa etária: '+d.age+(present(d.ageRank)?' ('+placement(d.ageRank)+')':''));
    if(present(d.category)) classifications.push('Categoria: '+d.category+(present(d.categoryRank)?' ('+placement(d.categoryRank)+')':''));
    fitted(classifications.join('   |   '),55,108,730,11,9,regular);
    page.drawLine({start:{x:54,y:87},end:{x:787,y:87},thickness:.7,color:rgb(.80,.84,.79)});
    draw('VO3 Chips · Cronometragem esportiva',55,65,10,bold,green);
    draw('Dados do resultado publicado em chips.vo3.com.br',55,47,9,regular,muted);
    doc.setTitle('Certificado - '+clean(d.name)+' - '+clean(race.name));
    doc.setAuthor('VO3 Chips');
    doc.setSubject('Participação e resultado individual');
    const slug=value=>normalize(value).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    return {bytes:await doc.save(),filename:'certificado-'+slug(race.id || race.name)+'-'+slug(d.number || d.name)+'.pdf'};
  }
  async function download(race, headers, row) {
    const {bytes,filename}=await generate(race,headers,row);
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    const link=document.createElement('a');link.href=url;link.download=filename;
    document.body.append(link);link.click();link.remove();
    // Allow time for mobile browsers to finish consuming the object URL.
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  window.VO3Certificates={eligible,generate,download};
})();
