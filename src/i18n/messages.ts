import type { AppLanguage } from './languages';

export interface LocalizedMessageTemplates {
  emailSubject: string;
  emailBody: string;
  whatsappBody: string;
  smsBody: string;
  dispatchEmailSubject: string;
  dispatchEmailBody: string;
  dispatchWhatsappBody: string;
  dispatchSmsBody: string;
  // Fragment helpers for rich invoice dispatch emails
  projectFor: (project: string) => string;
  dueLabel: (dueDate: string) => string;
  payOnlineLabel: (url: string) => string;
  tdsClause: (rate: number, gross: string) => string;
  tdsShortClause: (rate: number) => string;
  defaultStudioLabel: string;
  defaultClientLabel: string;
}

export const MESSAGE_TEMPLATES: Record<AppLanguage, LocalizedMessageTemplates> = {
  en: {
    emailSubject: 'Friendly Reminder: Invoice {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'Hi {{client}},',
      '',
      'Following up on open Invoice {{invoiceNumber}} from {{businessName}} for {{amount}} (due {{dueDate}}).',
      '{{note}}',
      'Please let us know if you need the PDF re-sent or have any questions.',
      '',
      'Thank you,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'Hi {{client}}, quick follow-up on Invoice {{invoiceNumber}} from {{businessName}} for {{amount}} (due {{dueDate}}).{{noteInline}} Thank you!',
    smsBody:
      'Hi {{client}}, quick reminder on Invoice {{invoiceNumber}} ({{amount}}, due {{dueDate}}) from {{businessName}}.{{noteInline}}',
    dispatchEmailSubject: 'Invoice {{invoiceNumber}} from {{businessName}} - {{amount}}',
    dispatchEmailBody: [
      'Hi {{client}},',
      '',
      'Please find attached Invoice {{invoiceNumber}}{{projectSuffix}} for {{amount}}{{tdsClause}}{{duePart}}.',
      '{{paySection}}',
      'Remittance details are included on the attached PDF invoice.',
      '',
      'Thank you,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'Hi {{client}}, sharing Invoice {{invoiceNumber}}{{projectParen}} from {{businessName}} for {{amount}}{{tdsShort}}.{{dueSentence}}{{payClause}} Let me know once processed - thank you!',
    dispatchSmsBody:
      'Hi {{client}}, Invoice {{invoiceNumber}} from {{businessName}} for {{amount}}{{duePart}}.{{payShort}} Sending PDF now.',
    projectFor: (p) => ` for ${p}`,
    dueLabel: (d) => ` (due ${d})`,
    payOnlineLabel: (url) => `Pay securely online: ${url}`,
    tdsClause: (rate, gross) => ` (net payable after ${rate}% TDS on ${gross} gross)`,
    tdsShortClause: (rate) => ` (net after ${rate}% TDS)`,
    defaultStudioLabel: 'Our Studio',
    defaultClientLabel: 'there',
  },

  hi: {
    emailSubject: 'भुगतान अनुस्मारक: चालान {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'नमस्ते {{client}},',
      '',
      '{{businessName}} की ओर से चालान संख्या {{invoiceNumber}} ({{amount}}, अंतिम तिथि {{dueDate}}) के भुगतान हेतु विनम्र अनुस्मारक।',
      '{{note}}',
      'यदि आपको PDF दोबारा चाहिए या कोई प्रश्न हो तो कृपया बताएं।',
      '',
      'धन्यवाद,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'नमस्ते {{client}}, {{businessName}} से चालान {{invoiceNumber}} ({{amount}}, अंतिम तिथि {{dueDate}}) के भुगतान की याद दिलाने हेतु संदेश।{{noteInline}} धन्यवाद!',
    smsBody:
      'नमस्ते {{client}}, {{businessName}} का चालान {{invoiceNumber}} ({{amount}}, देय तिथि {{dueDate}}) लंबित है।{{noteInline}} कृपया भुगतान होने पर सूचित करें।',
    dispatchEmailSubject: '{{businessName}} की ओर से चालान {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'नमस्ते {{client}},',
      '',
      'कृपया चालान संख्या {{invoiceNumber}}{{projectSuffix}} की PDF देखें। कुल देय राशि {{amount}}{{tdsClause}}{{duePart}} है।',
      '{{paySection}}',
      'बैंक और UPI भुगतान विवरण संलग्न PDF में दिए गए हैं।',
      '',
      'धन्यवाद,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'नमस्ते {{client}}, {{businessName}} से चालान {{invoiceNumber}}{{projectParen}} साझा कर रहे हैं। राशि: {{amount}}{{tdsShort}}।{{dueSentence}}{{payClause}} भुगतान होने पर कृपया सूचित करें, धन्यवाद!',
    dispatchSmsBody:
      'नमस्ते {{client}}, {{businessName}} से चालान {{invoiceNumber}} ({{amount}}{{duePart}}) भेजा गया है।{{payShort}}',
    projectFor: (p) => ` (${p} हेतु)`,
    dueLabel: (d) => ` (अंतिम तिथि ${d})`,
    payOnlineLabel: (url) => `ऑनलाइन सुरक्षित भुगतान करें: ${url}`,
    tdsClause: (rate, gross) => ` (कुल ${gross} पर ${rate}% TDS के बाद शुद्ध देय)`,
    tdsShortClause: (rate) => ` (${rate}% TDS के बाद)`,
    defaultStudioLabel: 'हमारा स्टूडियो',
    defaultClientLabel: 'जी',
  },

  mr: {
    emailSubject: 'पेमेंट स्मरणपत्र: बिल {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'नमस्कार {{client}},',
      '',
      '{{businessName}} कडील बिल क्रमांक {{invoiceNumber}} ({{amount}}, देय तारीख {{dueDate}}) च्या पेमेंटसाठी ही विनंती.',
      '{{note}}',
      'आपल्याला PDF पुन्हा हवी असल्यास किंवा काही शंका असल्यास कृपया कळवा.',
      '',
      'धन्यवाद,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'नमस्कार {{client}}, {{businessName}} चे बिल {{invoiceNumber}} ({{amount}}, देय तारीख {{dueDate}}) बद्दल छोटे स्मरणपत्र.{{noteInline}} धन्यवाद!',
    smsBody:
      'नमस्कार {{client}}, {{businessName}} चे बिल {{invoiceNumber}} ({{amount}}, देय तारीख {{dueDate}}) प्रलंबित आहे.{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} कडून बिल {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'नमस्कार {{client}},',
      '',
      'कृपया बिल क्रमांक {{invoiceNumber}}{{projectSuffix}} ची संलग्न PDF पाहा. देय रक्कम {{amount}}{{tdsClause}}{{duePart}} आहे.',
      '{{paySection}}',
      'बँक आणि UPI तपशील संलग्न PDF मध्ये दिले आहेत.',
      '',
      'धन्यवाद,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'नमस्कार {{client}}, {{businessName}} कडून बिल {{invoiceNumber}}{{projectParen}} पाठवत आहोत. रक्कम: {{amount}}{{tdsShort}}.{{dueSentence}}{{payClause}} पेमेंट झाल्यावर कळवा, धन्यवाद!',
    dispatchSmsBody:
      'नमस्कार {{client}}, {{businessName}} चे बिल {{invoiceNumber}} ({{amount}}{{duePart}}) पाठवले आहे.{{payShort}}',
    projectFor: (p) => ` (${p} साठी)`,
    dueLabel: (d) => ` (देय तारीख ${d})`,
    payOnlineLabel: (url) => `ऑनलाइन पेमेंट करा: ${url}`,
    tdsClause: (rate, gross) => ` (एकूण ${gross} वर ${rate}% TDS नंतर निव्वळ देय)`,
    tdsShortClause: (rate) => ` (${rate}% TDS नंतर)`,
    defaultStudioLabel: 'आमचा स्टुडिओ',
    defaultClientLabel: 'महोदय',
  },

  bn: {
    emailSubject: 'পেমেন্ট স্মারক: ইনভয়েস {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'নমস্কার {{client}},',
      '',
      '{{businessName}}-এর পক্ষ থেকে ইনভয়েস {{invoiceNumber}} ({{amount}}, শেষ তারিখ {{dueDate}}) এর পেমেন্টের জন্য বিনীত স্মরণপত্র।',
      '{{note}}',
      'PDF আবার প্রয়োজন হলে বা কোনো প্রশ্ন থাকলে দয়া করে জানান।',
      '',
      'ধন্যবাদ,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'নমস্কার {{client}}, {{businessName}}-এর ইনভয়েস {{invoiceNumber}} ({{amount}}, শেষ তারিখ {{dueDate}}) মনে করিয়ে দিচ্ছি।{{noteInline}} ধন্যবাদ!',
    smsBody:
      'নমস্কার {{client}}, {{businessName}}-এর ইনভয়েস {{invoiceNumber}} ({{amount}}, শেষ তারিখ {{dueDate}}) বকেয়া আছে।{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} থেকে ইনভয়েস {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'নমস্কার {{client}},',
      '',
      'অনুগ্রহ করে সংযুক্ত ইনভয়েস {{invoiceNumber}}{{projectSuffix}} দেখুন। মোট প্রদেয় {{amount}}{{tdsClause}}{{duePart}}।',
      '{{paySection}}',
      'ব্যাংক ও UPI বিবরণ সংযুক্ত PDF-এ দেওয়া আছে।',
      '',
      'ধন্যবাদ,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'নমস্কার {{client}}, {{businessName}} থেকে ইনভয়েস {{invoiceNumber}}{{projectParen}} পাঠাচ্ছি। পরিমাণ: {{amount}}{{tdsShort}}।{{dueSentence}}{{payClause}} পেমেন্ট হলে জানাবেন, ধন্যবাদ!',
    dispatchSmsBody:
      'নমস্কার {{client}}, {{businessName}}-এর ইনভয়েস {{invoiceNumber}} ({{amount}}{{duePart}}) পাঠানো হয়েছে।{{payShort}}',
    projectFor: (p) => ` (${p}-এর জন্য)`,
    dueLabel: (d) => ` (শেষ তারিখ ${d})`,
    payOnlineLabel: (url) => `অনলাইনে নিরাপদে পেমেন্ট করুন: ${url}`,
    tdsClause: (rate, gross) => ` (মোট ${gross}-এর উপর ${rate}% TDS বাদে নিট প্রদেয়)`,
    tdsShortClause: (rate) => ` (${rate}% TDS বাদে)`,
    defaultStudioLabel: 'আমাদের স্টুডিও',
    defaultClientLabel: 'মহাশয়',
  },

  kn: {
    emailSubject: 'ಪಾವತಿ ಜ್ಞಾಪನೆ: ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'ನಮಸ್ಕಾರ {{client}},',
      '',
      '{{businessName}} ವತಿಯಿಂದ ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}} ({{amount}}, ಕೊನೆಯ ದಿನಾಂಕ {{dueDate}}) ಪಾವತಿಗಾಗಿ ಸೌಜನ್ಯದ ಜ್ಞಾಪನೆ.',
      '{{note}}',
      'PDF ಮತ್ತೊಮ್ಮೆ ಬೇಕಾದರೆ ಅಥವಾ ಯಾವುದೇ ಪ್ರಶ್ನೆ ಇದ್ದರೆ ದಯವಿಟ್ಟು ತಿಳಿಸಿ.',
      '',
      'ಧನ್ಯವಾದಗಳು,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'ನಮಸ್ಕಾರ {{client}}, {{businessName}} ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}} ({{amount}}, ಕೊನೆಯ ದಿನಾಂಕ {{dueDate}}) ಕುರಿತು ಸಣ್ಣ ಜ್ಞಾಪನೆ.{{noteInline}} ಧನ್ಯವಾದಗಳು!',
    smsBody:
      'ನಮಸ್ಕಾರ {{client}}, {{businessName}} ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}} ({{amount}}, ಕೊನೆಯ ದಿನಾಂಕ {{dueDate}}) ಬಾಕಿಯಿದೆ.{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} ವತಿಯಿಂದ ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'ನಮಸ್ಕಾರ {{client}},',
      '',
      'ದಯವಿಟ್ಟು ಲಗತ್ತಿಸಲಾದ ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}}{{projectSuffix}} PDF ನೋಡಿ. ಒಟ್ಟು ಮೊತ್ತ {{amount}}{{tdsClause}}{{duePart}}.',
      '{{paySection}}',
      'ಬ್ಯಾಂಕ್ ಮತ್ತು UPI ವಿವರಗಳು ಲಗತ್ತಿಸಿದ PDF ನಲ್ಲಿವೆ.',
      '',
      'ಧನ್ಯವಾದಗಳು,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'ನಮಸ್ಕಾರ {{client}}, {{businessName}} ಇಂದ ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}}{{projectParen}} ಕಳುಹಿಸುತ್ತಿದ್ದೇವೆ. ಮೊತ್ತ: {{amount}}{{tdsShort}}.{{dueSentence}}{{payClause}} ಪಾವತಿಯಾದ ನಂತರ ತಿಳಿಸಿ, ಧನ್ಯವಾದಗಳು!',
    dispatchSmsBody:
      'ನಮಸ್ಕಾರ {{client}}, {{businessName}} ಇನ್ವಾಯ್ಸ್ {{invoiceNumber}} ({{amount}}{{duePart}}) ಕಳುಹಿಸಲಾಗಿದೆ.{{payShort}}',
    projectFor: (p) => ` (${p} ಗಾಗಿ)`,
    dueLabel: (d) => ` (ಕೊನೆಯ ದಿನಾಂಕ ${d})`,
    payOnlineLabel: (url) => `ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಪಾವತಿಸಿ: ${url}`,
    tdsClause: (rate, gross) => ` (ಒಟ್ಟು ${gross} ಮೇಲೆ ${rate}% TDS ನಂತರ ನಿವ್ವಳ)`,
    tdsShortClause: (rate) => ` (${rate}% TDS ನಂತರ)`,
    defaultStudioLabel: 'ನಮ್ಮ ಸ್ಟುಡಿಯೋ',
    defaultClientLabel: 'ಅವರೇ',
  },

  ta: {
    emailSubject: 'கட்டண நினைவூட்டல்: விலைப்பட்டியல் {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'வணக்கம் {{client}},',
      '',
      '{{businessName}} சார்பாக விலைப்பட்டியல் {{invoiceNumber}} ({{amount}}, கடைசி தேதி {{dueDate}}) கட்டணத்திற்கான அன்பான நினைவூட்டல்.',
      '{{note}}',
      'PDF மீண்டும் தேவைப்பட்டால் அல்லது சந்தேகம் இருந்தால் தெரிவிக்கவும்.',
      '',
      'நன்றி,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'வணக்கம் {{client}}, {{businessName}} விலைப்பட்டியல் {{invoiceNumber}} ({{amount}}, கடைசி தேதி {{dueDate}}) குறித்த சிறு நினைவூட்டல்.{{noteInline}} நன்றி!',
    smsBody:
      'வணக்கம் {{client}}, {{businessName}} விலைப்பட்டியல் {{invoiceNumber}} ({{amount}}, கடைசி தேதி {{dueDate}}) நிலுவையில் உள்ளது.{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} வழங்கும் விலைப்பட்டியல் {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'வணக்கம் {{client}},',
      '',
      'இணைக்கப்பட்டுள்ள விலைப்பட்டியல் {{invoiceNumber}}{{projectSuffix}} PDF-ஐ பார்க்கவும். மொத்த தொகை {{amount}}{{tdsClause}}{{duePart}}.',
      '{{paySection}}',
      'வங்கி மற்றும் UPI விவரங்கள் இணைக்கப்பட்ட PDF-இல் உள்ளன.',
      '',
      'நன்றி,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'வணக்கம் {{client}}, {{businessName}} விலைப்பட்டியல் {{invoiceNumber}}{{projectParen}} பகிரப்படுகிறது. தொகை: {{amount}}{{tdsShort}}.{{dueSentence}}{{payClause}} செலுத்தியவுடன் தெரியப்படுத்தவும், நன்றி!',
    dispatchSmsBody:
      'வணக்கம் {{client}}, {{businessName}} விலைப்பட்டியல் {{invoiceNumber}} ({{amount}}{{duePart}}) அனுப்பப்பட்டுள்ளது.{{payShort}}',
    projectFor: (p) => ` (${p} பணிக்காக)`,
    dueLabel: (d) => ` (கடைசி தேதி ${d})`,
    payOnlineLabel: (url) => `ஆன்லைனில் பாதுகாப்பாக செலுத்த: ${url}`,
    tdsClause: (rate, gross) => ` (மொத்தம் ${gross}-இல் ${rate}% TDS போக நிகர தொகை)`,
    tdsShortClause: (rate) => ` (${rate}% TDS போக)`,
    defaultStudioLabel: 'எங்கள் ஸ்டுடியோ',
    defaultClientLabel: 'அவர்களே',
  },

  te: {
    emailSubject: 'చెల్లింపు జ్ఞాపిక: ఇన్‌వాయిస్ {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'నమస్కారం {{client}},',
      '',
      '{{businessName}} తరఫున ఇన్‌వాయిస్ {{invoiceNumber}} ({{amount}}, చివరి తేదీ {{dueDate}}) చెల్లింపు కోసం సున్నితమైన గుర్తుచేసే సందేశం.',
      '{{note}}',
      'PDF మళ్లీ కావాలంటే లేదా ఏదైనా సందేహం ఉంటే దయచేసి తెలియజేయండి.',
      '',
      'ధన్యవాదాలు,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'నమస్కారం {{client}}, {{businessName}} ఇన్‌వాయిస్ {{invoiceNumber}} ({{amount}}, చివరి తేదీ {{dueDate}}) గురించి చిన్న రిమైండర్.{{noteInline}} ధన్యవాదాలు!',
    smsBody:
      'నమస్కారం {{client}}, {{businessName}} ఇన్‌వాయిస్ {{invoiceNumber}} ({{amount}}, చివరి తేదీ {{dueDate}}) పెండింగ్‌లో ఉంది.{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} నుండి ఇన్‌వాయిస్ {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'నమస్కారం {{client}},',
      '',
      'దయచేసి జతచేసిన ఇన్‌వాయిస్ {{invoiceNumber}}{{projectSuffix}} PDF చూడండి. మొత్తం చెల్లించవలసినది {{amount}}{{tdsClause}}{{duePart}}.',
      '{{paySection}}',
      'బ్యాంకు మరియు UPI వివరాలు PDF లో పొందుపరచబడ్డాయి.',
      '',
      'ధన్యవాదాలు,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'నమస్కారం {{client}}, {{businessName}} నుండి ఇన్‌వాయిస్ {{invoiceNumber}}{{projectParen}} పంపుతున్నాము. మొత్తం: {{amount}}{{tdsShort}}.{{dueSentence}}{{payClause}} చెల్లించిన తర్వాత తెలియజేయండి, ధన్యవాదాలు!',
    dispatchSmsBody:
      'నమస్కారం {{client}}, {{businessName}} ఇన్‌వాయిస్ {{invoiceNumber}} ({{amount}}{{duePart}}) పంపబడింది.{{payShort}}',
    projectFor: (p) => ` (${p} కోసం)`,
    dueLabel: (d) => ` (చివరి తేదీ ${d})`,
    payOnlineLabel: (url) => `ఆన్‌లైన్‌లో చెల్లించండి: ${url}`,
    tdsClause: (rate, gross) => ` (మొత్తం ${gross} పై ${rate}% TDS తర్వాత నికర)`,
    tdsShortClause: (rate) => ` (${rate}% TDS తర్వాత)`,
    defaultStudioLabel: 'మా స్టూడియో',
    defaultClientLabel: 'గారు',
  },

  ml: {
    emailSubject: 'പേയ്‌മെന്റ് ഓർമ്മപ്പെടുത്തൽ: ഇൻവോയ്‌സ് {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'നമസ്കാരം {{client}},',
      '',
      '{{businessName}}-ൽ നിന്നുള്ള ഇൻവോയ്‌സ് {{invoiceNumber}} ({{amount}}, അവസാന തീയതി {{dueDate}}) അടയ്ക്കുന്നതിനുള്ള സൗഹൃദ ഓർമ്മപ്പെടുത്തൽ.',
      '{{note}}',
      'PDF വീണ്ടും ആവശ്യമുണ്ടെങ്കിലോ സംശയങ്ങളുണ്ടെങ്കിലോ ദയവായി അറിയിക്കുക.',
      '',
      'നന്ദി,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'നമസ്കാരം {{client}}, {{businessName}} ഇൻവോയ്‌സ് {{invoiceNumber}} ({{amount}}, അവസാന തീയതി {{dueDate}}) കുറിച്ചുള്ള ചെറിയ ഓർമ്മപ്പെടുത്തൽ.{{noteInline}} നന്ദി!',
    smsBody:
      'നമസ്കാരം {{client}}, {{businessName}} ഇൻവോയ്‌സ് {{invoiceNumber}} ({{amount}}, അവസാന തീയതി {{dueDate}}) ബാക്കിയുണ്ട്.{{noteInline}}',
    dispatchEmailSubject: '{{businessName}}-ൽ നിന്നുള്ള ഇൻവോയ്‌സ് {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'നമസ്കാരം {{client}},',
      '',
      'ദയവായി ഇൻവോയ്‌സ് {{invoiceNumber}}{{projectSuffix}} PDF കാണുക. ആകെ തുക {{amount}}{{tdsClause}}{{duePart}}.',
      '{{paySection}}',
      'ബാങ്ക്, UPI വിവരങ്ങൾ PDF-ൽ നൽകിയിട്ടുണ്ട്.',
      '',
      'നന്ദി,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'നമസ്കാരം {{client}}, {{businessName}} ഇൻവോയ്‌സ് {{invoiceNumber}}{{projectParen}} പങ്കിടുന്നു. തുക: {{amount}}{{tdsShort}}.{{dueSentence}}{{payClause}} പണമടച്ച ശേഷം അറിയിക്കുമല്ലോ, നന്ദി!',
    dispatchSmsBody:
      'നമസ്കാരം {{client}}, {{businessName}} ഇൻവോയ്‌സ് {{invoiceNumber}} ({{amount}}{{duePart}}) അയച്ചിട്ടുണ്ട്.{{payShort}}',
    projectFor: (p) => ` (${p} വർക്കിനായി)`,
    dueLabel: (d) => ` (അവസാന തീയതി ${d})`,
    payOnlineLabel: (url) => `ഓൺലൈനായി പണമടയ്ക്കുക: ${url}`,
    tdsClause: (rate, gross) => ` (ആകെ ${gross}-ൽ ${rate}% TDS കഴിഞ്ഞുള്ള തുക)`,
    tdsShortClause: (rate) => ` (${rate}% TDS കഴിഞ്ഞ്)`,
    defaultStudioLabel: 'ഞങ്ങളുടെ സ്റ്റുഡിയോ',
    defaultClientLabel: 'സാർ',
  },

  or: {
    emailSubject: 'ପେମେଣ୍ଟ ସ୍ମାରକ: ଇନଭଏସ୍ {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'ନମସ୍କାର {{client}},',
      '',
      '{{businessName}} ପକ୍ଷରୁ ଇନଭଏସ୍ {{invoiceNumber}} ({{amount}}, ଶେଷ ତାରିଖ {{dueDate}}) ପେମେଣ୍ଟ ପାଇଁ ବିନମ୍ର ଅନୁରୋଧ।',
      '{{note}}',
      'ଯଦି PDF ପୁଣି ଦରକାର ହୁଏ କିମ୍ବା କୌଣସି ପ୍ରଶ୍ନ ଥାଏ, ଦୟାକରି ଜଣାନ୍ତୁ।',
      '',
      'ଧନ୍ୟବାଦ,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'ନମସ୍କାର {{client}}, {{businessName}} ର ଇନଭଏସ୍ {{invoiceNumber}} ({{amount}}, ଶେଷ ତାରିଖ {{dueDate}}) ବିଷୟରେ ଛୋଟ ସ୍ମାରକ।{{noteInline}} ଧନ୍ୟବାଦ!',
    smsBody:
      'ନମସ୍କାର {{client}}, {{businessName}} ର ଇନଭଏସ୍ {{invoiceNumber}} ({{amount}}, ଶେଷ ତାରିଖ {{dueDate}}) ବାକି ଅଛି।{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} ରୁ ଇନଭଏସ୍ {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'ନମସ୍କାର {{client}},',
      '',
      'ଦୟାକରି ସଂଲଗ୍ନ ଇନଭଏସ୍ {{invoiceNumber}}{{projectSuffix}} PDF ଦେଖନ୍ତୁ। ମୋଟ ଦେୟ {{amount}}{{tdsClause}}{{duePart}}।',
      '{{paySection}}',
      'ବ୍ୟାଙ୍କ ଏବଂ UPI ବିବରଣୀ PDF ରେ ଦିଆଯାଇଛି।',
      '',
      'ଧନ୍ୟବାଦ,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'ନମସ୍କାର {{client}}, {{businessName}} ରୁ ଇନଭଏସ୍ {{invoiceNumber}}{{projectParen}} ପଠାଉଛୁ। ପରିମାଣ: {{amount}}{{tdsShort}}।{{dueSentence}}{{payClause}} ପେମେଣ୍ଟ ହେଲେ ଜଣାଇବେ, ଧନ୍ୟବାଦ!',
    dispatchSmsBody:
      'ନମସ୍କାର {{client}}, {{businessName}} ର ଇନଭଏସ୍ {{invoiceNumber}} ({{amount}}{{duePart}}) ପଠାଯାଇଛି।{{payShort}}',
    projectFor: (p) => ` (${p} ପାଇଁ)`,
    dueLabel: (d) => ` (ଶେଷ ତାରିଖ ${d})`,
    payOnlineLabel: (url) => `ଅନଲାଇନରେ ପେମେଣ୍ଟ କରନ୍ତୁ: ${url}`,
    tdsClause: (rate, gross) => ` (ମୋଟ ${gross} ଉପରେ ${rate}% TDS ପରେ ଶୁଦ୍ଧ)`,
    tdsShortClause: (rate) => ` (${rate}% TDS ପରେ)`,
    defaultStudioLabel: 'ଆମ ଷ୍ଟୁଡିଓ',
    defaultClientLabel: 'ଜୀ',
  },

  gu: {
    emailSubject: 'પેમેન્ટ રીમાઇન્ડર: બિલ {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'નમસ્તે {{client}},',
      '',
      '{{businessName}} તરફથી બિલ નંબર {{invoiceNumber}} ({{amount}}, છેલ્લી તારીખ {{dueDate}}) ની ચુકવણી માટે વિનમ્ર યાદગીરી.',
      '{{note}}',
      'જો તમને PDF ફરીથી જોઈએ અથવા કોઈ પ્રશ્ન હોય તો કૃપા કરીને જણાવશો.',
      '',
      'આભાર,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'નમસ્તે {{client}}, {{businessName}} નું બિલ {{invoiceNumber}} ({{amount}}, છેલ્લી તારીખ {{dueDate}}) અંગે નાની યાદગીરી.{{noteInline}} આભાર!',
    smsBody:
      'નમસ્તે {{client}}, {{businessName}} નું બિલ {{invoiceNumber}} ({{amount}}, છેલ્લી તારીખ {{dueDate}}) બાકી છે.{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} તરફથી બિલ {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'નમસ્તે {{client}},',
      '',
      'કૃપા કરીને જોડેલું બિલ નંબર {{invoiceNumber}}{{projectSuffix}} PDF જુઓ. કુલ ચુકવવાપાત્ર રકમ {{amount}}{{tdsClause}}{{duePart}} છે.',
      '{{paySection}}',
      'બેંક અને UPI ની વિગતો PDF માં આપવામાં આવી છે.',
      '',
      'આભાર,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'નમસ્તે {{client}}, {{businessName}} તરફથી બિલ {{invoiceNumber}}{{projectParen}} મોકલી રહ્યા છીએ. રકમ: {{amount}}{{tdsShort}}.{{dueSentence}}{{payClause}} પેમેન્ટ થાય એટલે જણાવશો, આભાર!',
    dispatchSmsBody:
      'નમસ્તે {{client}}, {{businessName}} નું બિલ {{invoiceNumber}} ({{amount}}{{duePart}}) મોકલ્યું છે.{{payShort}}',
    projectFor: (p) => ` (${p} માટે)`,
    dueLabel: (d) => ` (છેલ્લી તારીખ ${d})`,
    payOnlineLabel: (url) => `ઓનલાઇન સુરક્ષિત પેમેન્ટ કરો: ${url}`,
    tdsClause: (rate, gross) => ` (કુલ ${gross} પર ${rate}% TDS પછી ચોખ્ખી રકમ)`,
    tdsShortClause: (rate) => ` (${rate}% TDS પછી)`,
    defaultStudioLabel: 'અમારો સ્ટુડિયો',
    defaultClientLabel: 'જી',
  },

  mwr: {
    emailSubject: 'पेमेंट री याद: बिल {{invoiceNumber}} - {{amount}}',
    emailBody: [
      'राम राम जी {{client}},',
      '',
      '{{businessName}} सूं बिल नंबर {{invoiceNumber}} ({{amount}}, आखिरी तारीख {{dueDate}}) रा पेमेंट वास्ते आ विनम्र यादगीरी है।',
      '{{note}}',
      'जे थांनै PDF पाछी चाइजै या कोई बात पूछणी होवै तो किरपा करनै बताजो।',
      '',
      'घणो धन्यवाद,',
      '{{businessName}}',
    ].join('\n'),
    whatsappBody:
      'राम राम जी {{client}}, {{businessName}} रो बिल {{invoiceNumber}} ({{amount}}, आखिरी तारीख {{dueDate}}) बाबत छोटी सी यादगीरी।{{noteInline}} घणो धन्यवाद!',
    smsBody:
      'राम राम जी {{client}}, {{businessName}} रो बिल {{invoiceNumber}} ({{amount}}, तारीख {{dueDate}}) बाकी है।{{noteInline}}',
    dispatchEmailSubject: '{{businessName}} सूं बिल {{invoiceNumber}} - {{amount}}',
    dispatchEmailBody: [
      'राम राम जी {{client}},',
      '',
      'किरपा करनै जुड़्योड़ो बिल नंबर {{invoiceNumber}}{{projectSuffix}} री PDF देख लीजो। कुल देय रकम {{amount}}{{tdsClause}}{{duePart}} है।',
      '{{paySection}}',
      'बैंक अर UPI री जाणकारी PDF में दी हुई है।',
      '',
      'घणो धन्यवाद,',
      '{{businessName}}',
    ].join('\n'),
    dispatchWhatsappBody:
      'राम राम जी {{client}}, {{businessName}} सूं बिल {{invoiceNumber}}{{projectParen}} भेज रिया हां। रकम: {{amount}}{{tdsShort}}।{{dueSentence}}{{payClause}} पेमेंट हो जावै जद बता दीजो, घणो धन्यवाद!',
    dispatchSmsBody:
      'राम राम जी {{client}}, {{businessName}} रो बिल {{invoiceNumber}} ({{amount}}{{duePart}}) भेज्यो है।{{payShort}}',
    projectFor: (p) => ` (${p} काम वास्ते)`,
    dueLabel: (d) => ` (तारीख ${d})`,
    payOnlineLabel: (url) => `ऑनलाइन पेमेंट करो: ${url}`,
    tdsClause: (rate, gross) => ` (कुल ${gross} माथै ${rate}% TDS पछे देय)`,
    tdsShortClause: (rate) => ` (${rate}% TDS पछे)`,
    defaultStudioLabel: 'म्हारो स्टूडियो',
    defaultClientLabel: 'जी',
  },
};

export function getLocalizedMessageTemplates(
  language: AppLanguage = 'en'
): LocalizedMessageTemplates {
  return MESSAGE_TEMPLATES[language] || MESSAGE_TEMPLATES.en;
}
