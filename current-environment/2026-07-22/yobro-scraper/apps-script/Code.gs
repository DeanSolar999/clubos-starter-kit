function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  const data = JSON.parse(e.postData.contents);

  // 本週場次分頁
  let current = sheet.getSheetByName('本週場次');
  if (!current) current = sheet.insertSheet('本週場次');

  // 歷史紀錄分頁
  let history = sheet.getSheetByName('歷史紀錄');
  if (!history) history = sheet.insertSheet('歷史紀錄');

  if (data.action === 'update_current') {
    // 清空本週場次，重新寫入
    current.clear();
    // 標題行
    current.appendRow(['場次名稱', '場地', '日期', '時間', '費用', '報名/上限', '正取人數', '備取人數', '正取名單', '備取名單', '更新時間']);

    for (const session of data.sessions) {
      current.appendRow([
        session.label,
        session.venue,
        session.date,
        session.time,
        session.price,
        session.registered + '/' + session.capacity,
        session.regulars.length,
        session.waitlist.length,
        session.regulars.join(', '),
        session.waitlist.join(', '),
        data.timestamp
      ]);
    }

    // 同時寫入歷史紀錄
    for (const session of data.sessions) {
      history.appendRow([
        data.timestamp,
        session.label,
        session.venue,
        session.date,
        session.time,
        session.price,
        session.registered + '/' + session.capacity,
        session.regulars.length,
        session.waitlist.length,
        session.regulars.join(', '),
        session.waitlist.join(', ')
      ]);
    }
  }

  return ContentService.createTextOutput(JSON.stringify({ status: 'ok', count: data.sessions.length }))
    .setMimeType(ContentService.MimeType.JSON);
}

// 初次部署時設定歷史紀錄標題（步驟 4 執行此函式）
function setup() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  let history = sheet.getSheetByName('歷史紀錄');
  if (!history) history = sheet.insertSheet('歷史紀錄');
  history.appendRow(['擷取時間', '場次名稱', '場地', '日期', '時間', '費用', '報名/上限', '正取人數', '備取人數', '正取名單', '備取名單']);
}
