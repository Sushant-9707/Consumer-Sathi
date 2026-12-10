export interface KnowledgeProcedureStep {
  step: string;
  stepHi: string;
  authority: string;
  authorityHi: string;
}

export interface Passage {
  id: string;
  document: string;
  act: string;
  section: string;
  authority: string;
  authorityName: string;
  url: string;
  officialUrl: string;
  keywords: string[];
  needsVerification: boolean;
  text: string;
  verbatimText: string;
  procedureSteps: KnowledgeProcedureStep[];
}

const INDIA_CODE_CPA_2019_URL = 'https://www.indiacode.nic.in/handle/123456789/15256';
const CONSUMER_AFFAIRS_ACT_RULES_URL =
  'https://consumeraffairs.nic.in/acts-and-rules/consumer-protection';
const NCH_PORTAL_URL = 'https://consumerhelpline.gov.in/';
const EDAAKHIL_URL = 'https://edaakhil.nic.in';

const SHARED_STEPS = {
  writtenSellerNotice: {
    step: 'Send a written notice with the invoice, warranty card, or proof of defect/deficiency to the trader, manufacturer, or service provider demanding repair, replacement, or refund within the stipulated period (or 30 days).',
    stepHi:
      'बिल, वारंटी कार्ड और उत्पाद में दोष या सेवा में कमी के प्रमाण के साथ विक्रेता, निर्माता या सेवा प्रदाता को मरम्मत, बदलाव या रिफंड के लिए लिखित शिकायत/नोटिस भेजें।',
    authority: 'Seller / Manufacturer / Service Provider',
    authorityHi: 'विक्रेता / निर्माता / सेवा प्रदाता',
  },
  grievanceOfficer: {
    step: "Write to the e-commerce platform's Grievance Officer with your order ID and supporting documents. The officer must acknowledge the complaint within 48 hours and resolve it within one month.",
    stepHi:
      'ऑर्डर आईडी और दस्तावेज़ों के साथ ई-कॉमर्स कंपनी के शिकायत अधिकारी (Grievance Officer) को लिखित शिकायत भेजें। उन्हें 48 घंटे में पावती देनी होगी और एक महीने के भीतर निवारण करना होगा।',
    authority: 'Grievance Officer of the e-commerce entity',
    authorityHi: 'ई-कॉमर्स कंपनी का शिकायत अधिकारी',
  },
  nch1915: {
    step: 'Register a pre-litigation complaint with the National Consumer Helpline by calling 1915, sending an SMS to 8800001915, or filing online at consumerhelpline.gov.in.',
    stepHi:
      'राष्ट्रीय उपभोक्ता हेल्पलाइन पर प्री-लिटिगेशन शिकायत दर्ज करें: 1915 पर कॉल करें, 8800001915 पर एसएमएस भेजें या consumerhelpline.gov.in पर ऑनलाइन पंजीकरण करें।',
    authority: 'National Consumer Helpline',
    authorityHi: 'राष्ट्रीय उपभोक्ता हेल्पलाइन',
  },
  commissionEjagriti: {
    step: 'If unresolved, file a formal consumer complaint within two years of the cause of action online via e-jagriti.gov.in / e-Daakhil before the appropriate Commission based on consideration paid: District Commission (up to Rs 50 lakh), State Commission (above Rs 50 lakh up to Rs 2 crore), or National Commission (above Rs 2 crore).',
    stepHi:
      'यदि समस्या हल न हो, तो शिकायत का कारण उत्पन्न होने के दो वर्ष के भीतर e-jagriti.gov.in / e-Daakhil पर ऑनलाइन शिकायत दर्ज करें: जिला आयोग (₹50 लाख तक), राज्य आयोग (₹50 लाख से अधिक और ₹2 करोड़ तक), या राष्ट्रीय आयोग (₹2 करोड़ से अधिक)।',
    authority: 'District / State / National Consumer Disputes Redressal Commission',
    authorityHi: 'जिला / राज्य / राष्ट्रीय उपभोक्ता विवाद निवारण आयोग',
  },
  ccpaReport: {
    step: 'Submit a complaint with screenshots, broadcast details, or product claims to the Central Consumer Protection Authority (CCPA) or through National Consumer Helpline (1915 / consumerhelpline.gov.in) to seek investigation and discontinuation directions.',
    stepHi:
      'विज्ञापन के स्क्रीनशॉट, लिंक या दावे के प्रमाण के साथ केंद्रीय उपभोक्ता संरक्षण प्राधिकरण (CCPA) या राष्ट्रीय उपभोक्ता हेल्पलाइन (1915 / consumerhelpline.gov.in) पर भ्रामक विज्ञापन की शिकायत दर्ज करें।',
    authority: 'Central Consumer Protection Authority (CCPA)',
    authorityHi: 'केंद्रीय उपभोक्ता संरक्षण प्राधिकरण (CCPA)',
  },
} as const;

export const KNOWLEDGE_BASE: Passage[] = [
  {
    id: 'cpa2019-sec2-10',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 2(10)',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: ['defect', 'quality', 'quantity', 'fault', 'goods', 'imperfection'],
    needsVerification: false,
    text: "Section 2(10): 'defect' means any fault, imperfection or shortcoming in the quality, quantity, potency, purity or standard which is required to be maintained by or under any law for the time being in force or under any contract, express or implied or as is claimed by the trader in any manner whatsoever in relation to any goods.",
    verbatimText:
      "Section 2(10): 'defect' means any fault, imperfection or shortcoming in the quality, quantity, potency, purity or standard which is required to be maintained by or under any law for the time being in force or under any contract, express or implied or as is claimed by the trader in any manner whatsoever in relation to any goods.",
    procedureSteps: [
      SHARED_STEPS.writtenSellerNotice,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec2-11',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 2(11)',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'deficiency',
      'service',
      'shortcoming',
      'inadequacy',
      'fault',
      'negligence',
      'withholding',
    ],
    needsVerification: false,
    text: "Section 2(11): 'deficiency' means any fault, imperfection, shortcoming or inadequacy in the quality, nature and manner of performance which is required to be maintained by or under any law for the time being in force or has been undertaken to be performed by a person in pursuance of a contract or otherwise in relation to any service and includes— (i) any act of negligence or omission or commission by such person which causes loss or injury to the consumer; and (ii) deliberate withholding of relevant information by such person to the consumer.",
    verbatimText:
      "Section 2(11): 'deficiency' means any fault, imperfection, shortcoming or inadequacy in the quality, nature and manner of performance which is required to be maintained by or under any law for the time being in force or has been undertaken to be performed by a person in pursuance of a contract or otherwise in relation to any service and includes— (i) any act of negligence or omission or commission by such person which causes loss or injury to the consumer; and (ii) deliberate withholding of relevant information by such person to the consumer.",
    procedureSteps: [
      SHARED_STEPS.writtenSellerNotice,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec2-28',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 2(28)',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'misleading advertisement',
      'false description',
      'guarantee',
      'deception',
      'unfair trade practice',
    ],
    needsVerification: false,
    text: "Section 2(28): 'misleading advertisement' in relation to any product or service, means an advertisement, which— (i) falsely describes such product or service; or (ii) gives a false guarantee to, or is likely to mislead the consumers as to the nature, substance, quantity or quality of such product or service; or (iii) conveys an express or implied representation which, if made by the manufacturer or seller or service provider thereof, would constitute an unfair trade practice; or (iv) deliberately conceals important information.",
    verbatimText:
      "Section 2(28): 'misleading advertisement' in relation to any product or service, means an advertisement, which— (i) falsely describes such product or service; or (ii) gives a false guarantee to, or is likely to mislead the consumers as to the nature, substance, quantity or quality of such product or service; or (iii) conveys an express or implied representation which, if made by the manufacturer or seller or service provider thereof, would constitute an unfair trade practice; or (iv) deliberately conceals important information.",
    procedureSteps: [
      SHARED_STEPS.ccpaReport,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec2-47',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 2(47)',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'unfair trade practice',
      'refusal to refund',
      'withdrawing defective goods',
      'cancellation',
      'false representation',
    ],
    needsVerification: false,
    text: "Section 2(47): 'unfair trade practice' means a trade practice which, for the purpose of promoting the sale, use or supply of any goods or for the provision of any service, adopts any unfair method or unfair or deceptive practice including refusing, after selling goods or providing services, to take back or withdraw defective goods or to discontinue deficient services and refund the consideration paid therefor within the period stipulated in the bill or cash memorandum or within a period of thirty days if no such period is stipulated.",
    verbatimText:
      "Section 2(47): 'unfair trade practice' means a trade practice which, for the purpose of promoting the sale, use or supply of any goods or for the provision of any service, adopts any unfair method or unfair or deceptive practice including refusing, after selling goods or providing services, to take back or withdraw defective goods or to discontinue deficient services and refund the consideration paid therefor within the period stipulated in the bill or cash memorandum or within a period of thirty days if no such period is stipulated.",
    procedureSteps: [
      SHARED_STEPS.writtenSellerNotice,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec84-prod-liability',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 84',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'product liability',
      'manufacturer liability',
      'manufacturing defect',
      'design defect',
      'express warranty',
      'harm',
    ],
    needsVerification: false,
    text: 'Section 84: Liability of product manufacturer: (1) A product manufacturer shall be liable in a product liability action, if— (a) the product contains a manufacturing defect; or (b) the product is defective in design; or (c) there is a deviation from manufacturing specifications; or (d) the product does not conform to the express warranty; or (e) the product fails to contain adequate instructions of correct usage to prevent any harm or any warning regarding improper or incorrect usage.',
    verbatimText:
      'Section 84: Liability of product manufacturer: (1) A product manufacturer shall be liable in a product liability action, if— (a) the product contains a manufacturing defect; or (b) the product is defective in design; or (c) there is a deviation from manufacturing specifications; or (d) the product does not conform to the express warranty; or (e) the product fails to contain adequate instructions of correct usage to prevent any harm or any warning regarding improper or incorrect usage.',
    procedureSteps: [
      {
        step: 'Preserve the defective product, purchase invoice, express warranty document, and evidence of any harm caused, and submit a written claim to the product manufacturer.',
        stepHi:
          'दोषपूर्ण उत्पाद, खरीद बिल, वारंटी दस्तावेज़ और हुई क्षति के प्रमाण सुरक्षित रखें तथा उत्पाद निर्माता को लिखित दावा भेजें।',
        authority: 'Product Manufacturer',
        authorityHi: 'उत्पाद निर्माता',
      },
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec85-service-liability',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 85',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'product service provider',
      'service liability',
      'inadequate service',
      'contractual failure',
    ],
    needsVerification: false,
    text: 'Section 85: Liability of product service provider: A product service provider shall be liable in a product liability action, if— (a) the service provided by him was faulty or imperfect or deficient or inadequate in quality, nature or manner of performance; or (b) there was an act of omission or commission or negligence or conscious withholding of any information which caused harm; or (c) the service provider did not issue adequate instructions or warnings; or (d) the service did not conform to express warranty or the terms and conditions of the contract.',
    verbatimText:
      'Section 85: Liability of product service provider: A product service provider shall be liable in a product liability action, if— (a) the service provided by him was faulty or imperfect or deficient or inadequate in quality, nature or manner of performance; or (b) there was an act of omission or commission or negligence or conscious withholding of any information which caused harm; or (c) the service provider did not issue adequate instructions or warnings; or (d) the service did not conform to express warranty or the terms and conditions of the contract.',
    procedureSteps: [
      {
        step: 'Document the service contract, warranty terms, and deficiency or harm caused, and submit a written grievance to the service provider.',
        stepHi:
          'सेवा अनुबंध, वारंटी शर्तों तथा सेवा में हुई कमी या क्षति का विवरण दर्ज कर सेवा प्रदाता को लिखित शिकायत भेजें।',
        authority: 'Product Service Provider',
        authorityHi: 'उत्पाद सेवा प्रदाता',
      },
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec86-seller-liability',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 86',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'product seller liability',
      'substantial control',
      'modification',
      'alteration',
      'independent express warranty',
    ],
    needsVerification: false,
    text: "Section 86: Liability of product seller: A product seller who is not a product manufacturer shall be liable in a product liability action, if— (a) he has exercised substantial control over the designing, testing, manufacturing, packaging or labelling of a product; or (b) he has altered or modified the product and such alteration was a substantial factor in causing the harm; or (c) he has made an independent express warranty not conforming to the manufacturer's warranty; or (d) the manufacturer is not subject to the law or cannot be identified.",
    verbatimText:
      "Section 86: Liability of product seller: A product seller who is not a product manufacturer shall be liable in a product liability action, if— (a) he has exercised substantial control over the designing, testing, manufacturing, packaging or labelling of a product; or (b) he has altered or modified the product and such alteration was a substantial factor in causing the harm; or (c) he has made an independent express warranty not conforming to the manufacturer's warranty; or (d) the manufacturer is not subject to the law or cannot be identified.",
    procedureSteps: [
      SHARED_STEPS.writtenSellerNotice,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec21-ccpa-penalties',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 21',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'CCPA penalty',
      'misleading advertisement penalty',
      'endorser penalty',
      'fine',
      'ten lakh',
      'fifty lakh',
    ],
    needsVerification: false,
    text: 'Section 21: Power of Central Authority to issue directions and penalties against false or misleading advertisements: (1) Where the Central Authority is satisfied after investigation that any advertisement is false or misleading and is prejudicial to the interest of any consumer or is in contravention of consumer rights, it may, by order, issue directions to discontinue or modify such advertisement. (2) The Central Authority may impose on any manufacturer or endorser a penalty which may extend to ten lakh rupees; and for every subsequent contravention, a penalty extending to fifty lakh rupees.',
    verbatimText:
      'Section 21: Power of Central Authority to issue directions and penalties against false or misleading advertisements: (1) Where the Central Authority is satisfied after investigation that any advertisement is false or misleading and is prejudicial to the interest of any consumer or is in contravention of consumer rights, it may, by order, issue directions to discontinue or modify such advertisement. (2) The Central Authority may impose on any manufacturer or endorser a penalty which may extend to ten lakh rupees; and for every subsequent contravention, a penalty extending to fifty lakh rupees.',
    procedureSteps: [
      SHARED_STEPS.ccpaReport,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec34-district-comm',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 34',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'District Commission jurisdiction',
      'pecuniary limit',
      'territorial jurisdiction',
      'residence of complainant',
      'resides',
      'residence',
      'territorial',
      'home',
      'local limits',
      'where to file',
    ],
    needsVerification: true,
    text: 'Section 34: Jurisdiction of District Commission: (1) Subject to the other provisions of this Act, the District Commission shall have jurisdiction to entertain complaints where the value of the goods or services paid as consideration does not exceed the prescribed limit (prescribed as ₹50 Lakh under 2021 Rules). (2) A complaint shall be instituted in a District Commission within the local limits of whose jurisdiction: (a) the opposite party resides or carries on business; or (d) the complainant resides or personally works for gain.',
    verbatimText:
      'Section 34: Jurisdiction of District Commission: (1) Subject to the other provisions of this Act, the District Commission shall have jurisdiction to entertain complaints where the value of the goods or services paid as consideration does not exceed the prescribed limit (prescribed as ₹50 Lakh under 2021 Rules). (2) A complaint shall be instituted in a District Commission within the local limits of whose jurisdiction: (a) the opposite party resides or carries on business; or (d) the complainant resides or personally works for gain.',
    procedureSteps: [
      SHARED_STEPS.nch1915,
      {
        step: 'Identify the District Commission having territorial jurisdiction where the opposite party carries on business or where you reside/personally work for gain, provided consideration paid is up to Rs 50 lakh.',
        stepHi:
          'यदि चुकाई गई राशि ₹50 लाख तक है, तो वह जिला आयोग चुनें जिसके स्थानीय क्षेत्राधिकार में विपक्षी व्यवसाय करता है या जहाँ आप स्वयं निवास करते हैं अथवा कार्य करते हैं।',
        authority: 'District Consumer Disputes Redressal Commission',
        authorityHi: 'जिला उपभोक्ता विवाद निवारण आयोग',
      },
      {
        step: 'File the complaint petition with invoices and fee payment electronically via e-jagriti.gov.in / e-Daakhil within two years of the cause of action.',
        stepHi:
          'शिकायत का कारण उत्पन्न होने के दो वर्ष के भीतर बिल और शुल्क के साथ e-jagriti.gov.in / e-Daakhil पर ऑनलाइन शिकायत दर्ज करें।',
        authority: 'District / State / National Consumer Disputes Redressal Commission',
        authorityHi: 'जिला / राज्य / राष्ट्रीय उपभोक्ता विवाद निवारण आयोग',
      },
    ],
  },
  {
    id: 'cpa2019-sec35-filing-complaint',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 35',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: [
      'manner of filing complaint',
      'electronic filing',
      'e-Daakhil',
      'fee payment',
      'admissibility',
      'online',
      'electronic',
      'how to file',
      'fee',
    ],
    needsVerification: false,
    text: 'Section 35: Manner in which complaint shall be made: (1) A complaint, in relation to any goods sold or delivered or agreed to be sold or delivered or any service provided or agreed to be provided, may be filed with a District Commission by the consumer or any recognised consumer association. (2) Every complaint filed shall be accompanied with such fee and in such manner, including electronic form, as may be prescribed.',
    verbatimText:
      'Section 35: Manner in which complaint shall be made: (1) A complaint, in relation to any goods sold or delivered or agreed to be sold or delivered or any service provided or agreed to be provided, may be filed with a District Commission by the consumer or any recognised consumer association. (2) Every complaint filed shall be accompanied with such fee and in such manner, including electronic form, as may be prescribed.',
    procedureSteps: [
      SHARED_STEPS.nch1915,
      {
        step: 'Prepare the complaint petition, list of dates, invoice/receipt copies, and prior notice/correspondence with the opposite party.',
        stepHi:
          'शिकायत याचिका, तिथियों का विवरण, बिल/रसीद की प्रतियाँ तथा विपक्षी को भेजे गए पूर्व पत्राचार या नोटिस को संकलित करें।',
        authority: 'Consumer / Recognised Consumer Association',
        authorityHi: 'उपभोक्ता / मान्यता प्राप्त उपभोक्ता संघ',
      },
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cpa2019-sec69-limitation',
    document: 'Consumer Protection Act, 2019',
    act: 'Consumer Protection Act, 2019',
    section: 'Section 69',
    authority: 'Ministry of Law and Justice',
    authorityName: 'Ministry of Law and Justice',
    url: INDIA_CODE_CPA_2019_URL,
    officialUrl: INDIA_CODE_CPA_2019_URL,
    keywords: ['limitation period', 'two years', 'delay condonation', 'cause of action', 'time limit'],
    needsVerification: false,
    text: 'Section 69: Limitation period: (1) The District Commission, the State Commission or the National Commission shall not admit a complaint unless it is filed within two years from the date on which the cause of action has arisen. (2) A complaint may be entertained after the period specified in sub-section (1), if the complainant satisfies the Commission that he had sufficient cause for not filing the complaint within such period, recording reasons for condoning such delay.',
    verbatimText:
      'Section 69: Limitation period: (1) The District Commission, the State Commission or the National Commission shall not admit a complaint unless it is filed within two years from the date on which the cause of action has arisen. (2) A complaint may be entertained after the period specified in sub-section (1), if the complainant satisfies the Commission that he had sufficient cause for not filing the complaint within such period, recording reasons for condoning such delay.',
    procedureSteps: [
      SHARED_STEPS.nch1915,
      {
        step: 'File a formal complaint online on e-jagriti.gov.in / e-Daakhil within two years from the date on which the cause of action arose (District: up to Rs 50 lakh; State: above Rs 50 lakh up to Rs 2 crore; National: above Rs 2 crore).',
        stepHi:
          'शिकायत का कारण उत्पन्न होने की तिथि से दो वर्ष के भीतर e-jagriti.gov.in / e-Daakhil पर औपचारिक शिकायत दर्ज करें (जिला आयोग: ₹50 लाख तक; राज्य आयोग: ₹50 लाख से ₹2 करोड़ तक; राष्ट्रीय आयोग: ₹2 करोड़ से अधिक)।',
        authority: 'District / State / National Consumer Disputes Redressal Commission',
        authorityHi: 'जिला / राज्य / राष्ट्रीय उपभोक्ता विवाद निवारण आयोग',
      },
      {
        step: 'If the two-year limitation period has expired, attach a separate condonation-of-delay application explaining the sufficient cause under Section 69(2) for the Commission to record reasons and consider admission.',
        stepHi:
          'यदि दो वर्ष की समय-सीमा समाप्त हो चुकी है, तो धारा 69(2) के अंतर्गत देरी के पर्याप्त कारण का उल्लेख करते हुए विलंब माफी (condonation of delay) आवेदन संलग्न करें।',
        authority: 'District / State / National Consumer Disputes Redressal Commission',
        authorityHi: 'जिला / राज्य / राष्ट्रीय उपभोक्ता विवाद निवारण आयोग',
      },
    ],
  },
  {
    id: 'ecom-rules-2020-rule4-duties',
    document: 'Consumer Protection (E-Commerce) Rules, 2020',
    act: 'Consumer Protection (E-Commerce) Rules, 2020',
    section: 'Rule 4 & 5',
    authority: 'Ministry of Consumer Affairs, Food and Public Distribution',
    authorityName: 'Ministry of Consumer Affairs, Food and Public Distribution',
    url: CONSUMER_AFFAIRS_ACT_RULES_URL,
    officialUrl: CONSUMER_AFFAIRS_ACT_RULES_URL,
    keywords: [
      'e-commerce duties',
      'grievance officer',
      '48 hours acknowledgement',
      'one month resolution',
      'contact details',
    ],
    needsVerification: true,
    text: 'Rule 4 & 5: Duties of e-commerce entities and marketplace entities: (1) Every e-commerce entity shall establish an adequate grievance redressal mechanism and appoint a Grievance Officer whose name, designation and contact details shall be displayed prominently on its platform. (2) The Grievance Officer shall acknowledge the receipt of any consumer complaint within forty-eight hours and redress the complaint within one month from the date of receipt. (3) Entities shall not adopt any unfair trade practice or manipulate the price of goods or services offered on its platform.',
    verbatimText:
      'Rule 4 & 5: Duties of e-commerce entities and marketplace entities: (1) Every e-commerce entity shall establish an adequate grievance redressal mechanism and appoint a Grievance Officer whose name, designation and contact details shall be displayed prominently on its platform. (2) The Grievance Officer shall acknowledge the receipt of any consumer complaint within forty-eight hours and redress the complaint within one month from the date of receipt. (3) Entities shall not adopt any unfair trade practice or manipulate the price of goods or services offered on its platform.',
    procedureSteps: [
      SHARED_STEPS.grievanceOfficer,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'ecom-rules-2020-rule6-cancellation',
    document: 'Consumer Protection (E-Commerce) Rules, 2020',
    act: 'Consumer Protection (E-Commerce) Rules, 2020',
    section: 'Rule 6 & 7',
    authority: 'Ministry of Consumer Affairs, Food and Public Distribution',
    authorityName: 'Ministry of Consumer Affairs, Food and Public Distribution',
    url: CONSUMER_AFFAIRS_ACT_RULES_URL,
    officialUrl: CONSUMER_AFFAIRS_ACT_RULES_URL,
    keywords: [
      'cancellation charges',
      'unilateral cancellation',
      'return policy',
      'consent for purchase',
      'pre-ticked boxes forbidden',
    ],
    needsVerification: true,
    text: 'Rule 6 & 7: Cancellation charges and refund rules: (1) No e-commerce entity shall impose cancellation charges on consumers cancelling after confirming purchase unless similar charges are also borne by the e-commerce entity if they cancel the purchase order unilaterally for any reason. (2) No e-commerce entity shall manipulate search results or discriminate against sellers. (3) No entity shall record consent for purchase automatically, including through pre-ticked checkboxes.',
    verbatimText:
      'Rule 6 & 7: Cancellation charges and refund rules: (1) No e-commerce entity shall impose cancellation charges on consumers cancelling after confirming purchase unless similar charges are also borne by the e-commerce entity if they cancel the purchase order unilaterally for any reason. (2) No e-commerce entity shall manipulate search results or discriminate against sellers. (3) No entity shall record consent for purchase automatically, including through pre-ticked checkboxes.',
    procedureSteps: [
      SHARED_STEPS.grievanceOfficer,
      SHARED_STEPS.nch1915,
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'nch-redressal-1915',
    document: 'National Consumer Helpline Redressal Guide',
    act: 'National Consumer Helpline Redressal Guide',
    section: 'NCH Standard Operating Procedure',
    authority: 'Ministry of Consumer Affairs, Food and Public Distribution',
    authorityName: 'Ministry of Consumer Affairs, Food and Public Distribution',
    url: NCH_PORTAL_URL,
    officialUrl: NCH_PORTAL_URL,
    keywords: [
      'NCH',
      '1915',
      'pre-litigation',
      'helpline',
      'toll-free',
      'convergence company',
      'docket',
    ],
    needsVerification: true,
    text: "National Consumer Helpline (NCH): A government-run informal grievance redressal platform. Consumers can call toll-free 1915, send SMS to 8800001915, or register on consumerhelpline.gov.in. NCH operates a 'Convergence Model' with more than 1,000 participating corporate companies where grievances are directly transmitted to brand nodal officers for pre-litigation settlement, avoiding court litigation in over 85% of cases.",
    verbatimText:
      "National Consumer Helpline (NCH): A government-run informal grievance redressal platform. Consumers can call toll-free 1915, send SMS to 8800001915, or register on consumerhelpline.gov.in. NCH operates a 'Convergence Model' with more than 1,000 participating corporate companies where grievances are directly transmitted to brand nodal officers for pre-litigation settlement, avoiding court litigation in over 85% of cases.",
    procedureSteps: [
      SHARED_STEPS.nch1915,
      {
        step: 'Note the NCH grievance docket number to track pre-litigation settlement through participating company nodal officers.',
        stepHi:
          'पंजीकरण के बाद प्राप्त NCH डॉकेट नंबर सुरक्षित रखें ताकि कंपनी के नोडल अधिकारी के स्तर पर समाधान की स्थिति ट्रैक की जा सके।',
        authority: 'National Consumer Helpline / Brand Nodal Officer',
        authorityHi: 'राष्ट्रीय उपभोक्ता हेल्पलाइन / कंपनी नोडल अधिकारी',
      },
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'edaakhil-process-overview',
    document: 'e-Daakhil Online Filing Manual',
    act: 'e-Daakhil Online Filing Manual',
    section: 'Portal Workflow Guide',
    authority: 'NCDRC / Ministry of Consumer Affairs',
    authorityName: 'NCDRC / Ministry of Consumer Affairs',
    url: EDAAKHIL_URL,
    officialUrl: EDAAKHIL_URL,
    keywords: [
      'e-Daakhil',
      'electronic filing',
      'online court fee',
      'complaint petition',
      'cause list',
      'video conference',
    ],
    needsVerification: true,
    text: 'e-Daakhil Portal (edaakhil.nic.in): Conceptualized by NCDRC and implemented by NIC, this portal enables hassle-free electronic filing of consumer complaints before District, State, and National Commissions. Consumers can register using mobile OTP, draft or upload petition PDF, upload index of documents, calculate and pay court fees online via payment gateway (Bharatkosh), receive SMS hearing alerts, and attend virtual hearings without hiring a mandatory lawyer.',
    verbatimText:
      'e-Daakhil Portal (edaakhil.nic.in): Conceptualized by NCDRC and implemented by NIC, this portal enables hassle-free electronic filing of consumer complaints before District, State, and National Commissions. Consumers can register using mobile OTP, draft or upload petition PDF, upload index of documents, calculate and pay court fees online via payment gateway (Bharatkosh), receive SMS hearing alerts, and attend virtual hearings without hiring a mandatory lawyer.',
    procedureSteps: [
      SHARED_STEPS.nch1915,
      {
        step: 'Register via mobile OTP on the official electronic filing portal (edaakhil.nic.in / e-jagriti.gov.in), upload the signed complaint petition PDF, index of documents, and invoices, and pay the applicable fee via Bharatkosh.',
        stepHi:
          'आधिकारिक ई-फाइलिंग पोर्टल (edaakhil.nic.in / e-jagriti.gov.in) पर मोबाइल ओटीपी से पंजीकरण करें, शिकायत याचिका PDF व दस्तावेज़ों का इंडेक्स अपलोड करें और Bharatkosh से शुल्क का भुगतान करें।',
        authority: 'e-Daakhil / e-Jagriti Portal (NCDRC / NIC)',
        authorityHi: 'e-Daakhil / e-Jagriti पोर्टल (NCDRC / NIC)',
      },
      SHARED_STEPS.commissionEjagriti,
    ],
  },
  {
    id: 'cdrc-jurisdiction-limits-2021',
    document: 'Consumer Protection Commission Jurisdiction Rules, 2021',
    act: 'Consumer Protection Commission Jurisdiction Rules, 2021',
    section: 'Rules 3, 4 and 5',
    authority: 'Ministry of Consumer Affairs, Food and Public Distribution',
    authorityName: 'Ministry of Consumer Affairs, Food and Public Distribution',
    url: CONSUMER_AFFAIRS_ACT_RULES_URL,
    officialUrl: CONSUMER_AFFAIRS_ACT_RULES_URL,
    keywords: [
      'pecuniary jurisdiction',
      'district commission 50 lakh',
      'state commission 2 crore',
      'national commission above 2 crore',
      'consideration paid',
    ],
    needsVerification: true,
    text: "Pecuniary Jurisdiction Thresholds (Rules 2021): (1) District Commission: Entertains complaints where value of goods or services paid as consideration does not exceed fifty lakh rupees (₹50,00,000). (2) State Commission: Entertains complaints where consideration paid exceeds fifty lakh rupees but does not exceed two crore rupees (₹2,00,00,000). (3) National Commission (NCDRC): Entertains complaints where consideration paid exceeds two crore rupees (₹2,00,00,000). Crucially, jurisdiction is calculated based on 'consideration paid', not the total compensation demanded.",
    verbatimText:
      "Pecuniary Jurisdiction Thresholds (Rules 2021): (1) District Commission: Entertains complaints where value of goods or services paid as consideration does not exceed fifty lakh rupees (₹50,00,000). (2) State Commission: Entertains complaints where consideration paid exceeds fifty lakh rupees but does not exceed two crore rupees (₹2,00,00,000). (3) National Commission (NCDRC): Entertains complaints where consideration paid exceeds two crore rupees (₹2,00,00,000). Crucially, jurisdiction is calculated based on 'consideration paid', not the total compensation demanded.",
    procedureSteps: [
      {
        step: 'Determine the value actually paid as consideration for the goods or services (excluding compensation claimed): up to Rs 50 lakh goes to the District Commission, above Rs 50 lakh up to Rs 2 crore goes to the State Commission, and above Rs 2 crore goes to the National Commission (NCDRC).',
        stepHi:
          'माँगे गए मुआवजे के बजाय वास्तव में चुकाई गई राशि (consideration paid) के आधार पर आयोग चुनें: ₹50 लाख तक जिला आयोग, ₹50 लाख से ₹2 करोड़ तक राज्य आयोग, और ₹2 करोड़ से अधिक राष्ट्रीय आयोग (NCDRC)।',
        authority: 'District / State / National Consumer Disputes Redressal Commission',
        authorityHi: 'जिला / राज्य / राष्ट्रीय उपभोक्ता विवाद निवारण आयोग',
      },
      SHARED_STEPS.nch1915,
      {
        step: 'File the complaint within two years of the cause of action electronically via e-jagriti.gov.in / e-Daakhil before the Commission matching your consideration tier.',
        stepHi:
          'अपनी चुकाई गई राशि की श्रेणी के अनुरूप आयोग के समक्ष दो वर्ष के भीतर e-jagriti.gov.in / e-Daakhil पर शिकायत दर्ज करें।',
        authority: 'District / State / National Consumer Disputes Redressal Commission',
        authorityHi: 'जिला / राज्य / राष्ट्रीय उपभोक्ता विवाद निवारण आयोग',
      },
    ],
  },
];
