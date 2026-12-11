/**
 * PDF Export v9
 * Global state kaynakları (tek kaynak prensibi):
 *   window._lastExamData  → sınav listesi  (app.js: doGenerateExamSchedule sonu)
 *   S.scheduleData        → ders programı  (app.js: doGenerateSchedule sonu)
 *   S.lastEnrollReport    → toplu kayıt    (app.js: auto-enroll sonu)
 *
 * updateSavePdfBtn() → app.js + pdf_export.js her ikisinden de çağrılır
 * mode-toggle listener → SADECE app.js'te (burada duplicate yok)
 */

// ─── Buton durum yönetimi ─────────────────────────────────────────────────────
window.updateSavePdfBtn = function () {
  const btn = document.getElementById('btn-save-pdf');
  if (!btn) return;

  const isExam = !!(document.getElementById('mode-toggle')?.checked);
  let hasData  = false;
  let tip      = '';

  if (isExam) {
    const ed = window._lastExamData;
    hasData   = !!(ed && Array.isArray(ed.sessions) && ed.sessions.length > 0);
    tip       = hasData
      ? 'Sınav Çizelgeleme Sistemi PDF indir'
      : '"Sınav Listesini Oluştur" butonuna tıklayın';
  } else {
    const sd = (typeof S !== 'undefined') ? S?.scheduleData     : null;
    const er = (typeof S !== 'undefined') ? S?.lastEnrollReport : null;
    hasData  = !!(sd?.schedule_grid) || !!(er?.report?.length);
    tip      = hasData
      ? 'Ders Çizelgeleme Sistemi PDF indir'
      : '"Program Oluştur" veya "Toplu Ders Kaydı" yapın';
  }

  // Buton HER ZAMAN tıklanabilir — disabled kullanma
  btn.removeAttribute('disabled');
  btn.title         = tip;
  btn.style.opacity = hasData ? '1'    : '0.55';
  btn.style.filter  = hasData ? 'none' : 'grayscale(0.35)';
  btn.style.cursor  = 'pointer';

  console.log('[PDF btn]', isExam ? 'Sınav' : 'Ders',
    '| hasData:', hasData,
    '| sessions:', window._lastExamData?.sessions?.length ?? 'null');
};

// ─── Click listener ───────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  const btn = document.getElementById('btn-save-pdf');
  if (btn) {
    btn.removeAttribute('disabled');   // HTML'deki disabled'ı garantili temizle
    btn.addEventListener('click', runExport);
    console.log('[PDF] click listener OK');
  }
  window.updateSavePdfBtn();  // başlangıç görsel durumu
});

// ─── Yardımcılar ─────────────────────────────────────────────────────────────
async function pageToPdf(pdf, divEl, PW, PH, ML) {
  const usable  = PW - 2 * ML;
  const canvas  = await html2canvas(divEl, {
    backgroundColor: '#1a1625', scale: 2.4,
    logging: false, useCORS: true, allowTaint: true,
  });
  const pxPerMm = canvas.width / usable;
  const maxH    = (PH - ML * 2) * pxPerMm;
  let offset    = 0;
  while (offset < canvas.height) {
    const h   = Math.min(maxH, canvas.height - offset);
    const tmp = document.createElement('canvas');
    tmp.width = canvas.width; tmp.height = h;
    tmp.getContext('2d').drawImage(canvas, 0, -offset);
    pdf.addImage(tmp.toDataURL('image/png'), 'PNG', ML, ML, usable, h / pxPerMm);
    offset += h;
    if (offset < canvas.height) pdf.addPage();
  }
}

function makeDiv(html) {
  const d = document.createElement('div');
  d.style.cssText = [
    'position:fixed', 'top:-9999px', 'left:0', 'width:1120px',
    'background:#1a1625', "font-family:'Outfit',Arial,sans-serif",
    'color:#ede9f8', 'padding:24px', 'box-sizing:border-box',
  ].join(';');
  d.innerHTML = html;
  return d;
}

function hdrHtml(title, sub, clr) {
  return `<div style="background:linear-gradient(135deg,#2a2440,#1e1838);
    border-radius:10px;padding:16px 20px;margin-bottom:16px;border-left:4px solid ${clr}">
    <div style="font-size:20px;font-weight:800;color:${clr};margin-bottom:4px">${title}</div>
    <div style="font-size:11px;color:#9b93c4;font-family:monospace">${sub}</div>
  </div>`;
}

function tblHtml(headers, rows, hdrClr) {
  const thSt = `padding:6px 10px;font-size:10px;font-weight:700;font-family:monospace;
    color:#1a1625;text-align:left;white-space:nowrap`;
  const ths = headers.map(h => `<th style="${thSt}">${h}</th>`).join('');
  const trs = rows.map((row, ri) => {
    const bg  = ri % 2 === 0 ? '#2a2440' : '#241e38';
    const tds = row.map((cell, ci) => {
      const c = ci === 0 ? '#c4a7f7' : ci === 1 ? '#ede9f8' : '#9b93c4';
      return `<td style="padding:5px 10px;font-size:11px;color:${c};
        border-top:1px solid #1e1838">${cell ?? '—'}</td>`;
    }).join('');
    return `<tr style="background:${bg}">${tds}</tr>`;
  }).join('');
  return `<table style="width:100%;border-collapse:collapse">
    <thead><tr style="background:${hdrClr}">${ths}</tr></thead>
    <tbody>${trs}</tbody>
  </table>`;
}

function addFooters(pdf, PW, PH, ML) {
  const n = pdf.internal.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(80, 60, 130); pdf.setLineWidth(0.25);
    pdf.line(ML, PH - 8, PW - ML, PH - 8);
    pdf.setFontSize(7); pdf.setTextColor(120, 100, 160);
    pdf.text(
      `Graf Teorisi Tabanli Ders & Sinav Cizelgeleme  |  Sayfa ${p}/${n}`,
      PW / 2, PH - 3, { align: 'center' }
    );
  }
}

function todayStr() {
  return new Date().toLocaleDateString('tr-TR',
    { day: '2-digit', month: 'long', year: 'numeric' });
}

// ─── Ana export ───────────────────────────────────────────────────────────────
async function runExport() {
  const { jsPDF } = window.jspdf || {};
  if (!jsPDF)       { alert('jsPDF kütüphanesi yüklenemedi.');       return; }
  if (!html2canvas) { alert('html2canvas kütüphanesi yüklenemedi.'); return; }

  const toggleChecked = !!(document.getElementById('mode-toggle')?.checked);
  const hasExamData   = !!(window._lastExamData?.sessions?.length);
  const hasCourseData = !!(
    (typeof S !== 'undefined' && S?.scheduleData?.schedule_grid) ||
    (typeof S !== 'undefined' && S?.lastEnrollReport?.report?.length)
  );

  // Sınav modu → sınav PDF
  if (toggleChecked) {
    if (!hasExamData) {
      // Kullanıcı sınav modunda ama liste oluşturmamış
      alert(
        'Sınav listesi bulunamadı.\n\n' +
        '"Sınav Listesini Oluştur" butonuna tıklayıp tekrar deneyin.'
      );
      return;
    }
    await exportExamPdf();
    return;
  }

  // Ders modu → ders/kayıt PDF
  if (hasCourseData) {
    await exportCoursePdf();
    return;
  }

  // Hiç veri yok
  alert('"Program Oluştur" veya "Toplu Ders Kaydı" yapıp tekrar deneyin.');
}

// ─── Ders programı PDF ────────────────────────────────────────────────────────
async function exportCoursePdf() {
  const { jsPDF } = window.jspdf;
  const sd  = (typeof S !== 'undefined') ? S?.scheduleData     : null;
  const er  = (typeof S !== 'undefined') ? S?.lastEnrollReport : null;

  if (!sd?.schedule_grid && er?.report?.length) {
    await exportEnrollPdf(); return;
  }
  if (!sd?.schedule_grid) {
    alert('Ders programı verisi bulunamadı.\n"Program Oluştur" butonuna tıklayın.');
    return;
  }

  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const PW=297, PH=210, ML=10;

  // STATE'ten satır üret
  const rows = [];
  const g = sd.schedule_grid;
  (g.days || []).forEach(day => {
    (g.hours || []).forEach(hour => {
      (g.grid?.[day]?.[hour] || []).forEach(crs => {
        rows.push([crs.code||'—', crs.name||'—', day, hour,
                   crs.classroom||'—', crs.instructor||'—']);
      });
    });
  });

  const sSel  = document.getElementById('student-select');
  const sName = (sSel?.options[sSel?.selectedIndex]?.text || '')
    .replace(/\s*\(.*\)/, '').trim() || 'Tüm Öğrenciler';
  const algo  = document.getElementById('math-algo')?.textContent || '–';
  const slots = document.getElementById('math-chromatic')?.textContent || '–';

  const div = makeDiv(
    hdrHtml(`${sName} — Ders Programı`,
            `${todayStr()}  |  Algoritma: ${algo}  |  Toplam Slot: ${slots}  |  ${rows.length} ders`,
            '#c4a7f7') +
    tblHtml(['Ders Kodu','Ders Adı','Gün','Saat','Derslik','Öğretim Üyesi'],
            rows.length ? rows : [['Veri yok','–','–','–','–','–']], '#c4a7f7')
  );
  document.body.appendChild(div);
  await new Promise(r => setTimeout(r, 80));
  await pageToPdf(pdf, div, PW, PH, ML);
  document.body.removeChild(div);

  addFooters(pdf, PW, PH, ML);
  pdf.save(`Ders_Cizelgeleme_Sistemi_${new Date().toISOString().slice(0,10)}.pdf`);
  console.log('[PDF] Ders:', rows.length, 'satır');
}

// ─── Toplu kayıt PDF ──────────────────────────────────────────────────────────
async function exportEnrollPdf() {
  const { jsPDF } = window.jspdf;
  const rep = (typeof S !== 'undefined') ? (S?.lastEnrollReport?.report || []) : [];
  if (!rep.length) { alert('Toplu kayıt verisi bulunamadı.'); return; }

  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const PW=297, PH=210, ML=10;

  const rows = rep.map(r => [
    r.student_name,
    r.class_level + '. Sınıf',
    `${r.total_akts}/30  (${r.remaining_akts} boş)`,
    (r.enrolled_codes  || []).join(', ') || '–',
    (r.failed_courses  || []).join(', ') || '–',
    (r.upper_available || []).join(', ') || (r.class_level === 1 ? '1.sınıf üstten alamaz' : '–'),
  ]);

  const div = makeDiv(
    hdrHtml('Toplu Ders Kayıt Raporu',
            `${todayStr()}  |  ${rep.length} öğrenci`, '#a7f7d4') +
    tblHtml(['Öğrenci','Sınıf','AKTS','Dönem Dersleri','Alttan Kalan','Üstten Alınabilir'],
            rows, '#a7f7d4')
  );
  document.body.appendChild(div);
  await new Promise(r => setTimeout(r, 80));
  await pageToPdf(pdf, div, PW, PH, ML);
  document.body.removeChild(div);

  addFooters(pdf, PW, PH, ML);
  pdf.save(`Ders_Cizelgeleme_Sistemi_${new Date().toISOString().slice(0,10)}.pdf`);
  console.log('[PDF] Toplu kayıt:', rep.length, 'öğrenci');
}

// ─── Sınav programı PDF ───────────────────────────────────────────────────────
async function exportExamPdf() {
  const { jsPDF } = window.jspdf;
  const ed = window._lastExamData;

  if (!ed || !Array.isArray(ed.sessions) || ed.sessions.length === 0) {
    alert('Sınav verisi bulunamadı. "Sınav Listesini Oluştur" butonuna tekrar tıklayın.');
    return;
  }

  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const PW=297, PH=210, ML=10;

  // Sayfa 1: Sınav oturum tablosu — SADECE window._lastExamData'dan
  const examRows = [];
  ed.sessions.forEach(sess => {
    (sess.courses || []).forEach(crs => {
      if (!crs.code) return;
      const salons = (crs.salon_atamalari || [])
        .map(sa => `${sa.salon_adi}(${sa.ogrenci_sayisi})`)
        .join(' + ') || '—';
      examRows.push([
        crs.code,
        crs.name              || '—',
        sess.day              || '—',
        sess.hour             || '—',
        salons,
        String(crs.student_count || 0),
      ]);
    });
  });

  if (!examRows.length) {
    alert('Sınav programında gösterilecek ders bulunamadı.'); return;
  }

  const sub1 = `${todayStr()}  |  ${ed.num_sessions} oturum`
    + `  |  ${ed.total_students || 0} öğrenci`
    + `  |  ${(ed.algorithm || 'DSATUR').toUpperCase()}`;

  const div1 = makeDiv(
    hdrHtml('Sınav Çizelgeleme Sistemi', sub1, '#d4a7f7') +
    tblHtml(['Ders Kodu','Ders Adı','Gün','Saat','Salon(lar)','Öğrenci Sayısı'],
            examRows, '#d4a7f7')
  );
  document.body.appendChild(div1);
  await new Promise(r => setTimeout(r, 80));
  await pageToPdf(pdf, div1, PW, PH, ML);
  document.body.removeChild(div1);

  // Sayfa 2: Öğrenci-sınav listesi — SADECE window._lastExamData'dan
  const studentList = ed.student_exam_list || [];
  if (studentList.length) {
    pdf.addPage();
    const sRows = studentList.slice(0, 250).map(r => [
      r.ogrenci_adi || '—',
      (r.sinif ?? '?') + '. Sınıf',
      r.ders_kodu   || '—',
      r.ders_adi    || '—',
      r.gun         || '—',
      r.saat        || '—',
      r.salon       || '—',
    ]);
    const div2 = makeDiv(
      hdrHtml('Öğrenci Sınav Listesi',
              `${todayStr()}  |  ${sRows.length} öğrenci-sınav kaydı`, '#a7d4f7') +
      tblHtml(['Öğrenci','Sınıf','Ders Kodu','Ders Adı','Gün','Saat','Salon'],
              sRows, '#a7d4f7')
    );
    document.body.appendChild(div2);
    await new Promise(r => setTimeout(r, 80));
    await pageToPdf(pdf, div2, PW, PH, ML);
    document.body.removeChild(div2);
  }

  addFooters(pdf, PW, PH, ML);
  pdf.save(`Sinav_Cizelgeleme_Sistemi_${new Date().toISOString().slice(0,10)}.pdf`);
  console.log('[PDF] Sınav:', examRows.length, 'ders,',
              studentList.length, 'öğrenci,',
              pdf.internal.getNumberOfPages(), 'sayfa');
}
