export type CbtSubjectFaq = { question: string; answer: string };

export type CbtSubjectPageConfig = {
  slug: string;
  subject: string;
  displayName: string;
  seoTitle: string;
  seoDescription: string;
  intro: string;
  topics: string[];
  studyTip: string;
  faqs: CbtSubjectFaq[];
};

export const CBT_SUBJECT_PAGES: CbtSubjectPageConfig[] = [
  {
    slug: "use-of-english",
    subject: "Use of English",
    displayName: "Use of English",
    seoTitle: "JAMB Use of English CBT Practice | EDUKEN CONSULT",
    seoDescription: "Practise JAMB Use of English with comprehension, lexis, grammar and oral English topics in EDUKEN's subject-focused CBT practice.",
    intro: "Use of English is compulsory in UTME. Build accuracy with comprehension passages, lexis and structure, grammar, vocabulary and oral English. EDUKEN practice lets you attempt questions and review explanations after each session.",
    topics: ["Comprehension", "Lexis and Structure", "Grammar", "Oral English", "Vocabulary", "Sentence Completion", "Concord"],
    studyTip: "Read a passage once for its overall meaning before answering. Keep a short list of unfamiliar words and grammar patterns you miss during practice.",
    faqs: [
      { question: "How should I prepare for JAMB Use of English?", answer: "Practise comprehension, lexis and structure, grammar, vocabulary and oral English. Review every explanation and note the patterns behind your mistakes." },
      { question: "Is Use of English included in EDUKEN mixed mocks?", answer: "Yes. EDUKEN mixed mocks include Use of English automatically, together with three additional subjects selected by the student." },
      { question: "Does this page cover the complete official syllabus?", answer: "No. The topics listed are areas represented in EDUKEN's currently published practice bank. Always compare your preparation with the latest official JAMB syllabus." },
    ],
  },
  {
    slug: "mathematics",
    subject: "Mathematics",
    displayName: "Mathematics",
    seoTitle: "JAMB Mathematics CBT Practice | EDUKEN CONSULT",
    seoDescription: "Practise JAMB Mathematics with algebra, arithmetic, geometry, trigonometry, statistics and other available topic areas on EDUKEN.",
    intro: "Build confidence with calculations and problem-solving across number work, algebra, geometry, trigonometry and statistics. Work carefully through each step and review the explanation when an answer is wrong.",
    topics: ["Algebra", "Arithmetic", "Geometry", "Trigonometry", "Statistics", "Probability", "Mensuration"],
    studyTip: "Write out the steps instead of doing every calculation mentally. Check signs, units and rounding, especially when a question is presented as a word problem.",
    faqs: [
      { question: "What should I practise first in JAMB Mathematics?", answer: "Start with the areas you find difficult, then rotate through arithmetic, algebra, geometry, trigonometry and data topics. Use timed practice to improve accuracy under pressure." },
      { question: "Can I practise Mathematics on its own?", answer: "Yes. Open the CBT practice page from this guide and Mathematics will already be selected for subject practice." },
      { question: "Are the listed topics the full JAMB Mathematics syllabus?", answer: "No. They show topics represented in EDUKEN's currently published question bank, not a complete official syllabus. Check the latest JAMB syllabus as well." },
    ],
  },
  {
    slug: "biology",
    subject: "Biology",
    displayName: "Biology",
    seoTitle: "JAMB Biology CBT Practice | EDUKEN CONSULT",
    seoDescription: "Revise JAMB Biology with practice on ecology, cell biology, genetics, classification, evolution and other available topics.",
    intro: "Use focused practice to connect biological concepts with the processes they explain. EDUKEN's current Biology questions include areas such as cells, ecology, genetics, classification and human physiology.",
    topics: ["Ecology", "Cell Biology", "Genetics", "Evolution", "Classification", "Human Physiology", "Nutrition", "Reproduction"],
    studyTip: "Learn the function of each structure or process, not just its name. Compare related terms and use diagrams when revising systems, cells and life cycles.",
    faqs: [
      { question: "How can I improve my JAMB Biology score?", answer: "Revise concepts by topic, practise questions regularly and read explanations carefully. Pay attention to differences between similar biological terms and processes." },
      { question: "Can I start Biology practice directly from this page?", answer: "Yes. Choose the subject-practice button and EDUKEN opens the CBT page with Biology preselected." },
      { question: "Does the topic list represent the whole Biology syllabus?", answer: "No. It reflects topics represented in EDUKEN's currently published practice bank. Use the current official JAMB syllabus to check the full scope." },
    ],
  },
  {
    slug: "chemistry",
    subject: "Chemistry",
    displayName: "Chemistry",
    seoTitle: "JAMB Chemistry CBT Practice | EDUKEN CONSULT",
    seoDescription: "Practise JAMB Chemistry with atomic structure, bonding, acids and bases, organic chemistry, stoichiometry and more.",
    intro: "Strengthen your understanding of matter, reactions and chemical calculations. Current EDUKEN Chemistry practice includes atomic structure, chemical bonding, acids and bases, organic chemistry and quantitative problems.",
    topics: ["Atomic Structure", "Chemical Bonding", "Acids and Bases", "Organic Chemistry", "Stoichiometry", "Chemical Equilibrium", "Periodic Table"],
    studyTip: "Balance equations before calculating. Keep track of units and mole ratios, and connect reaction observations to the underlying chemical principles.",
    faqs: [
      { question: "Which Chemistry areas should I revise for UTME?", answer: "Practise the topics you find challenging, including atomic structure, bonding, acids and bases, organic chemistry and chemical calculations. Cross-check the latest official syllabus." },
      { question: "Can I practise Chemistry without starting a full mock?", answer: "Yes. Select Chemistry on the CBT practice page to start a subject-focused session." },
      { question: "Are all official Chemistry syllabus topics listed here?", answer: "No. This page highlights topics currently represented in EDUKEN's published practice bank; it is not a replacement for the official JAMB syllabus." },
    ],
  },
  {
    slug: "physics",
    subject: "Physics",
    displayName: "Physics",
    seoTitle: "JAMB Physics CBT Practice | EDUKEN CONSULT",
    seoDescription: "Prepare for JAMB Physics with practice on mechanics, electricity, waves, optics, heat, gravitational fields and more.",
    intro: "Physics practice combines concepts, units and calculations. Use this guide to focus on areas represented in EDUKEN's current bank, from mechanics and electricity to waves, optics and thermal physics.",
    topics: ["Mechanics", "Electricity", "Waves", "Optics", "Heat", "Gravitational Fields", "Magnetism"],
    studyTip: "Write the known quantities first, convert units before substituting, and check whether the final answer has the correct unit and reasonable magnitude.",
    faqs: [
      { question: "How do I prepare for calculation-based Physics questions?", answer: "Identify the principle involved, list the known quantities, choose the correct relationship and check units before calculating. Review explanations to understand the method." },
      { question: "Can I practise Physics as a single subject?", answer: "Yes. Start subject practice from this page and Physics will be preselected in EDUKEN CBT." },
      { question: "Does this page contain the complete official Physics syllabus?", answer: "No. The topic list reflects areas currently represented in EDUKEN's published practice bank. Use the latest JAMB syllabus for complete coverage." },
    ],
  },
  {
    slug: "economics",
    subject: "Economics",
    displayName: "Economics",
    seoTitle: "JAMB Economics CBT Practice | EDUKEN CONSULT",
    seoDescription: "Practise JAMB Economics with demand and supply, consumer behaviour, production, market structures, national income and more.",
    intro: "Build a clear understanding of how individuals, firms and governments make economic choices. EDUKEN's current Economics practice includes demand and supply, production, market structures, national income and public finance.",
    topics: ["Demand and Supply", "Consumer Behaviour", "Production", "Market Structures", "National Income", "Money and Banking", "Public Finance"],
    studyTip: "For each concept, learn the definition, the factors that affect it and the likely effect of a change. Use diagrams where they help explain market relationships.",
    faqs: [
      { question: "What is a good way to revise JAMB Economics?", answer: "Study one concept at a time, connect definitions to real examples and practise questions on demand, supply, production, markets and national income." },
      { question: "Can I start Economics practice from this guide?", answer: "Yes. The subject-practice link opens EDUKEN CBT with Economics selected." },
      { question: "Is this a complete Economics syllabus guide?", answer: "No. It lists topics represented in EDUKEN's current published question bank. Refer to the latest official JAMB syllabus for the full examination scope." },
    ],
  },
  {
    slug: "government",
    subject: "Government",
    displayName: "Government",
    seoTitle: "JAMB Government CBT Practice | EDUKEN CONSULT",
    seoDescription: "Prepare for JAMB Government with practice on constitutions, political parties, elections, citizenship, public administration and more.",
    intro: "Study political ideas and institutions through focused practice. Current EDUKEN Government questions cover areas such as constitutions, political parties, electoral systems, arms of government and public administration.",
    topics: ["Constitution", "Political Parties", "Electoral Systems", "Arms of Government", "Citizenship", "Public Administration", "International Relations"],
    studyTip: "Separate similar institutions by their powers, composition and responsibilities. When revising constitutional topics, connect each principle to the institution that applies it.",
    faqs: [
      { question: "How should I revise JAMB Government?", answer: "Organise your revision around political concepts and institutions. Compare their functions, powers and limitations, then practise questions and review explanations." },
      { question: "Can I practise Government alone on EDUKEN?", answer: "Yes. Use the subject-practice button to open the CBT page with Government preselected." },
      { question: "Are these all the topics in the official Government syllabus?", answer: "No. These are topics represented in EDUKEN's currently published practice bank. Check the latest official JAMB syllabus for complete coverage." },
    ],
  },
  {
    slug: "literature-in-english",
    subject: "Literature in English",
    displayName: "Literature in English",
    seoTitle: "JAMB Literature in English CBT Practice | EDUKEN CONSULT",
    seoDescription: "Practise JAMB Literature in English with questions on poetry, drama, prose, literary devices, characterisation and more.",
    intro: "Develop the skills to interpret literary texts and recognise how writers create meaning. EDUKEN's current Literature practice includes poetry, drama, prose, figures of speech and literary techniques.",
    topics: ["Poetry", "Drama", "Prose", "Literary Devices", "Figures of Speech", "Characterisation", "Plot and Setting"],
    studyTip: "Support each interpretation with evidence from the text. Distinguish the writer, narrator and characters, and pay attention to tone, setting and structure.",
    faqs: [
      { question: "What should I focus on when revising Literature in English?", answer: "Practise identifying literary forms and techniques, interpreting language and explaining how character, plot, setting and tone contribute to meaning." },
      { question: "Can I practise Literature in English separately?", answer: "Yes. Start subject practice from this page and EDUKEN CBT will preselect Literature in English." },
      { question: "Does this page replace the prescribed-text reading list?", answer: "No. It supports topic practice and does not replace reading the prescribed texts or checking the latest JAMB syllabus and reading requirements." },
    ],
  },
  {
    slug: "christian-religious-studies",
    subject: "Christian Religious Studies",
    displayName: "Christian Religious Studies (CRS)",
    seoTitle: "JAMB CRS CBT Practice | EDUKEN CONSULT",
    seoDescription: "Practise JAMB Christian Religious Studies with topics on Jesus, the Old and New Testaments, Acts, prophets and the early church.",
    intro: "Revise Christian Religious Studies through focused questions on biblical narratives, teachings and the development of the early church. EDUKEN's current practice bank includes both Old Testament and New Testament areas.",
    topics: ["Old Testament", "New Testament", "Life and Teachings of Jesus", "Acts of the Apostles", "Prophets", "Early Church", "Christian Ethics"],
    studyTip: "Keep biblical events in context: note the people involved, the setting, the sequence of events and the lesson the passage teaches.",
    faqs: [
      { question: "How can I prepare for JAMB CRS?", answer: "Revise biblical narratives and teachings in context, compare related events and practise questions that test both recall and interpretation." },
      { question: "Can I practise CRS on its own?", answer: "Yes. The subject-practice link opens EDUKEN CBT with Christian Religious Studies selected." },
      { question: "Does this page cover every CRS syllabus topic?", answer: "No. It lists areas currently represented in EDUKEN's published practice bank. Consult the latest official JAMB syllabus for the complete scope." },
    ],
  },
  {
    slug: "commerce",
    subject: "Commerce",
    displayName: "Commerce",
    seoTitle: "JAMB Commerce CBT Practice | EDUKEN CONSULT",
    seoDescription: "Prepare for JAMB Commerce with practice on aids to trade, business units, banking, insurance, marketing and consumer protection.",
    intro: "Explore how goods and services move from producers to consumers. Current EDUKEN Commerce practice includes aids to trade, business organisations, banking, insurance, marketing and consumer protection.",
    topics: ["Aids to Trade", "Business Units", "Banking", "Insurance", "Marketing", "Consumer Protection", "Warehousing"],
    studyTip: "Learn what each commercial service does, who provides it and how it supports trade. Compare similar services by purpose and risk covered.",
    faqs: [
      { question: "Which Commerce areas should I practise for UTME?", answer: "Start with aids to trade and business units, then revise banking, insurance, marketing and consumer protection. Use practice questions to check your understanding." },
      { question: "Can I start a Commerce CBT session directly?", answer: "Yes. Select the subject-practice button and Commerce will be preselected on the EDUKEN CBT page." },
      { question: "Is this the full official Commerce syllabus?", answer: "No. The topics are drawn from areas represented in EDUKEN's currently published question bank. Check the latest official JAMB syllabus for full coverage." },
    ],
  },
  {
    slug: "principles-of-accounts",
    subject: "Principles of Accounts",
    displayName: "Principles of Accounts",
    seoTitle: "JAMB Principles of Accounts CBT Practice | EDUKEN CONSULT",
    seoDescription: "Practise JAMB Principles of Accounts with double entry, trial balance, financial statements, bank reconciliation and depreciation.",
    intro: "Build confidence in recording, classifying and interpreting financial information. EDUKEN's current Principles of Accounts practice includes double entry, trial balance, bank reconciliation, financial statements and depreciation.",
    topics: ["Accounting Equation", "Double Entry", "Books of Original Entry", "Trial Balance", "Bank Reconciliation", "Financial Statements", "Depreciation", "Control Accounts"],
    studyTip: "Understand the reason behind each debit and credit. After posting entries, check that totals agree and that the final statement follows from the records.",
    faqs: [
      { question: "How should I practise Principles of Accounts for UTME?", answer: "Work through the accounting equation, double entry and books of original entry before moving to trial balance, reconciliation and financial statements. Review each calculation." },
      { question: "Can I practise Principles of Accounts on EDUKEN by itself?", answer: "Yes. The subject-practice link opens EDUKEN CBT with Principles of Accounts selected." },
      { question: "Does this page list the complete official syllabus?", answer: "No. It highlights topics represented in EDUKEN's currently published practice bank. Use the latest official JAMB syllabus for complete coverage." },
    ],
  },
];

export function getCbtSubjectPage(slug: string) {
  return CBT_SUBJECT_PAGES.find((page) => page.slug === slug);
}
