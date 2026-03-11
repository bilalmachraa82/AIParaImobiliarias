// ================================================================
// GOOGLE APPS SCRIPT — Cola este código no script.google.com
//
// INSTRUÇÕES:
// 1. Vai a https://script.google.com e cria um novo projecto
// 2. Cola este código todo
// 3. Clica "Implementar" > "Nova implementação"
// 4. Tipo: "App da Web"
// 5. Executar como: "Eu" (bilal.machraa@gmail.com)
// 6. Quem tem acesso: "Qualquer pessoa"
// 7. Copia o URL gerado e adiciona como GOOGLE_SHEETS_WEBHOOK_URL no Vercel
// ================================================================

const SHEET_NAME = 'Chamadas';

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);

    // Get or create the spreadsheet
    let ss;
    const files = DriveApp.getFilesByName('AiParaTi — Lia Call Tracking');

    if (files.hasNext()) {
      ss = SpreadsheetApp.open(files.next());
    } else {
      ss = SpreadsheetApp.create('AiParaTi — Lia Call Tracking');
      const sheet = ss.getActiveSheet();
      sheet.setName(SHEET_NAME);
      // Add headers
      sheet.appendRow([
        'Data/Hora', 'Empresa', 'Contacto', 'Telefone', 'Email',
        'Área', 'Interesse', 'Reunião', 'Data Reunião', 'Objeções',
        'Duração (s)', 'Status', 'HubSpot ID', 'Email Enviado', 'SMS Enviado',
        'Conversation ID'
      ]);
      // Format header
      sheet.getRange(1, 1, 1, 16).setFontWeight('bold').setBackground('#1B2A4A').setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
      // Auto-resize columns
      for (let i = 1; i <= 16; i++) sheet.autoResizeColumn(i);
    }

    let sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
    }

    // Append the row
    sheet.appendRow([
      data.timestamp || new Date().toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}),
      data.company || '',
      data.name || 'Desconhecido',
      data.phone || '',
      data.email || '',
      data.business_area || '',
      data.interest || 'Baixo',
      data.meeting_booked ? 'SIM' : 'Não',
      data.meeting_date || '',
      data.objections || '',
      data.duration || 0,
      data.status || '',
      data.hubspot_id || '',
      data.email_sent ? 'Sim' : 'Não',
      data.sms_sent || 'N/A',
      data.conversation_id || ''
    ]);

    // Color code interest level
    const lastRow = sheet.getLastRow();
    const interestCell = sheet.getRange(lastRow, 7);
    if (data.interest === 'Alto') {
      interestCell.setBackground('#C6EFCE');
    } else if (data.interest === 'Médio') {
      interestCell.setBackground('#FFEB9C');
    }

    // Highlight meetings booked
    if (data.meeting_booked) {
      sheet.getRange(lastRow, 8).setBackground('#C6EFCE').setFontWeight('bold');
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      spreadsheetId: ss.getId(),
      spreadsheetUrl: ss.getUrl(),
      row: lastRow
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: error.message
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// Test function — run this manually to verify
function testDoPost() {
  const testEvent = {
    postData: {
      contents: JSON.stringify({
        timestamp: new Date().toLocaleString('pt-PT'),
        company: 'Teste Empresa',
        name: 'João Teste',
        phone: '+351912345678',
        email: 'teste@exemplo.pt',
        business_area: 'Contabilidade',
        interest: 'Alto',
        meeting_booked: true,
        meeting_date: 'Sexta 10h',
        objections: '',
        duration: 120,
        status: 'completed',
        hubspot_id: '12345',
        email_sent: true,
        sms_sent: 'Sim',
        conversation_id: 'test_001'
      })
    }
  };

  const result = doPost(testEvent);
  Logger.log(result.getContent());
}
