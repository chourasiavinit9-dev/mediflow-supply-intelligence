// Bilingual feature titles, one-sentence purposes, and problem lines built from real snapshot numbers.
import { chooseForm, countLabel, type LocaleCode } from './copy'
import type { FeatureStats } from './featureStats'

export type FeatureKey = 'stockout' | 'expiry' | 'redistribution' | 'procurement' | 'ai'

export interface FeatureText {
  title: string
  purpose: string
  problem: string
}

export interface FeatureCopyBundle {
  badge: (index: number) => string
  problemLabel: string
  features: Record<FeatureKey, (stats: FeatureStats) => FeatureText>
}

const EN: FeatureCopyBundle = {
  badge: (index) => `Core feature ${index} of 5`,
  problemLabel: 'Problem it solves',
  features: {
    stockout: ({ stockout }) => ({
      title: 'Predictive Stockout Intelligence',
      purpose:
        'Forecasts daily demand for every facility and medicine so shortages are seen days before stock runs out.',
      problem: stockout.earliest
        ? `Unexpected shortages: ${stockout.critical} critical and ${countLabel(stockout.high, 'high risk')}; the first is ${stockout.earliest.medicine} at ${stockout.earliest.facility} in ${countLabel(stockout.earliest.days, 'day')} (${stockout.earliest.date}).`
        : 'Unexpected shortages: no stockout is forecast right now.',
    }),
    expiry: ({ expiry }) => ({
      title: 'Medicine Expiry Intelligence',
      purpose:
        'Estimates, batch by batch, how much stock will be used before it expires and what to do with the rest.',
      problem: expiry.worst
        ? `Expiry waste: ${countLabel(expiry.atRiskUnits, 'unit')} across ${countLabel(expiry.batches, 'batch', 'batches')} ${chooseForm(expiry.atRiskUnits, 'is', 'are')} at risk; the largest is ${countLabel(expiry.worst.units, 'unit')} of lot ${expiry.worst.lot} at ${expiry.worst.facility}, expiring in ${countLabel(expiry.worst.daysToExpiry, 'day')}.`
        : 'Expiry waste: no units are at risk of expiring unused.',
    }),
    redistribution: ({ redistribution }) => ({
      title: 'Smart Resource Redistribution',
      purpose:
        'Matches facilities with surplus to facilities in shortage and proposes safe transfers for an authorised person to approve.',
      problem: `Poor cross-facility visibility and inefficient distribution: ${countLabel(redistribution.pending, 'proposed transfer')} would move ${countLabel(redistribution.units, 'unit')}; ${countLabel(redistribution.blocked, 'candidate')} ${chooseForm(redistribution.blocked, 'was', 'were')} blocked by a constraint.`,
    }),
    procurement: ({ procurement }) => ({
      title: 'Intelligent Procurement Planning',
      purpose:
        'Works out when and how much to reorder from demand, stock, lead time and safety stock, and prefers a transfer when it is faster or cheaper.',
      problem: `Delayed procurement: ${countLabel(procurement.items, 'facility', 'facilities')} ${chooseForm(procurement.items, 'is at its', 'are at their')} reorder point; ${procurement.transferFirst} can be solved by transfer first, ${procurement.supplierOrders} ${chooseForm(procurement.supplierOrders, 'needs', 'need')} a supplier order.`,
    }),
    ai: ({ ai }) => ({
      title: 'AI Decision Intelligence',
      purpose:
        'Explains why a shortage may occur, which facilities are affected and which action reduces the risk, using only computed numbers.',
      problem: `${countLabel(ai.shortages, 'high-risk facility and medicine pair')} can be explained; each request makes one AI call or a labelled rule-based answer.`,
    }),
  },
}

const HI: FeatureCopyBundle = {
  badge: (index) => `मुख्य सुविधा ${index} / 5`,
  problemLabel: 'यह किस समस्या को हल करता है',
  features: {
    stockout: ({ stockout }) => ({
      title: 'पूर्वानुमान आधारित स्टॉकआउट इंटेलिजेंस',
      purpose:
        'हर केंद्र और दवा की दैनिक मांग का अनुमान लगाता है ताकि स्टॉक खत्म होने से कई दिन पहले कमी दिख जाए।',
      problem: stockout.earliest
        ? `अचानक कमी: ${stockout.critical} गंभीर और ${stockout.high} उच्च जोखिम; सबसे पहले ${stockout.earliest.facility} में ${stockout.earliest.medicine} ${stockout.earliest.days} दिन में (${stockout.earliest.date})।`
        : 'अचानक कमी: अभी कोई स्टॉकआउट अनुमानित नहीं है।',
    }),
    expiry: ({ expiry }) => ({
      title: 'दवा एक्सपायरी इंटेलिजेंस',
      purpose: 'हर बैच के लिए अनुमान लगाता है कि एक्सपायरी से पहले कितना उपयोग होगा और बाकी का क्या करें।',
      problem: expiry.worst
        ? `एक्सपायरी से बर्बादी: ${expiry.batches} बैच में ${countLabel(expiry.atRiskUnits, 'इकाई', 'इकाइयां')} जोखिम में; सबसे बड़ा ${expiry.worst.facility} का लॉट ${expiry.worst.lot} (${countLabel(expiry.worst.units, 'इकाई', 'इकाइयां')}, ${expiry.worst.daysToExpiry} दिन में एक्सपायर)।`
        : 'एक्सपायरी से बर्बादी: कोई इकाई बिना उपयोग एक्सपायर होने के जोखिम में नहीं है।',
    }),
    redistribution: ({ redistribution }) => ({
      title: 'स्मार्ट संसाधन पुनर्वितरण',
      purpose:
        'अधिशेष वाले केंद्रों को कमी वाले केंद्रों से जोड़ता है और अधिकृत व्यक्ति की मंजूरी के लिए सुरक्षित ट्रांसफ़र सुझाता है।',
      problem: `केंद्रों के बीच कम दृश्यता: ${redistribution.pending} प्रस्तावित ट्रांसफ़र ${countLabel(redistribution.units, 'इकाई', 'इकाइयां')} ${chooseForm(redistribution.pending, 'ले जाएगा', 'ले जाएंगे')}; ${redistribution.blocked} विकल्प किसी शर्त से रोके गए।`,
    }),
    procurement: ({ procurement }) => ({
      title: 'इंटेलिजेंट खरीद योजना',
      purpose:
        'मांग, स्टॉक, लीड टाइम और सुरक्षा स्टॉक से तय करता है कि कब और कितना मंगाएं, और ट्रांसफ़र तेज या सस्ता हो तो उसे प्राथमिकता देता है।',
      problem: `खरीद में देरी: ${procurement.items} ${chooseForm(procurement.items, 'केंद्र पुनः-ऑर्डर बिंदु पर है', 'केंद्र पुनः-ऑर्डर बिंदु पर हैं')}; ${procurement.transferFirst} ट्रांसफ़र से हल हो सकते हैं, ${procurement.supplierOrders} को आपूर्तिकर्ता ऑर्डर चाहिए।`,
    }),
    ai: ({ ai }) => ({
      title: 'एआई निर्णय इंटेलिजेंस',
      purpose:
        'केवल गणना किए गए आंकड़ों से बताता है कि कमी क्यों हो सकती है, कौन से केंद्र प्रभावित हैं और कौन सा कदम जोखिम घटाता है।',
      problem: `${chooseForm(ai.shortages, '1 उच्च जोखिम वाला केंद्र-दवा जोड़ा समझाया जा सकता है', `${ai.shortages} उच्च जोखिम वाले केंद्र-दवा जोड़े समझाए जा सकते हैं`)}; हर अनुरोध एक एआई कॉल या नियम-आधारित उत्तर देता है।`,
    }),
  },
}

export const FEATURE_COPY: Record<LocaleCode, FeatureCopyBundle> = { en: EN, hi: HI }
