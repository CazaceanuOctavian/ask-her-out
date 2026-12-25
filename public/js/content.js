// All copy on the site. The strings are final: do not reword or re-punctuate them.

// First day that can be chosen on the calendar (YYYY-MM-DD, read as a local date).
export const FIRST_SELECTABLE = '2026-12-28';

export const content = {
  names: {
    her: "Miruna",
    him: "Octavian"
  },
  questions: [
    {
      id: "Q1",
      type: "choice",
      question: "Sarmalele mele erau deja gata când am ajuns acasă",
      subtitle: "Trebuia să le facem amândoi, fiecare pe ale lui. Cum ne mai sincronizăm acum la nivel profund?",
      resultLabel: "Sentința pentru Octavian",
      options: [
        {
          answer: "Nu ne mai sincronizăm. Sunt supărată",
          resultText: "Supărare oficială",
          reply: "😭😭😭"
        },
        {
          answer: "Faci tu o oală de la zero, sub ochii mei",
          resultText: "O oală de la zero",
          reply: "Accept sentința."
        },
        {
          answer: "Reprogramăm ziua sarmalelor",
          resultText: "Sarmale reprogramate",
          reply: "Resincronizare programată"
        }
      ]
    },
    {
      id: "Q2",
      type: "choice",
      question: "„Nu mi-e foame, iau doar două.” Câte sarmale iei de fapt?",
      subtitle: null,
      resultLabel: "Porție declarată",
      options: [
        {
          answer: "Două. Sunt o persoană de cuvânt",
          resultText: "Două (suspect)",
          reply: "Minți"
        },
        {
          answer: "Șase, dar erau mici",
          resultText: "Șase, dar mici",
          reply: "Ai început cu „nu mi-e foame”, țin să precizez"
        },
        {
          answer: "Nu le număr, le simt",
          resultText: "Pe simțite",
          reply: "Gândim la fel"
        }
      ]
    },
    {
      id: "Q3",
      type: "choice",
      question: "Geografie, nivel avansat: unde se află Loloiești?",
      subtitle: null,
      resultLabel: null,
      options: [
        {
          answer: "Între Paris și Milano, evident",
          resultText: null,
          reply: "Corect. Parisul e cunoscut și ca „micul Loloiești”"
        },
        {
          answer: "La stânga, după ce dispare semnalul",
          resultText: null,
          reply: "Corect. Dacă GPS-ul oftează, ești aproape."
        },
        {
          answer: "Nu e un loc, e o stare de spirit",
          resultText: null,
          reply: "Corect. Unii o caută o viață întreagă"
        },
        {
          answer: "Nu există, e o conspirație",
          resultText: null,
          reply: "Exact asta vrea primăria din Loloiești să crezi."
        }
      ]
    },
    {
      id: "Q4",
      type: "choice",
      question: "City break de lux în Loloiești. Ce vizităm prima dată?",
      subtitle: null,
      resultLabel: null,
      options: [
        {
          answer: "Turnul Eiffel, cel original",
          resultText: null,
          reply: "E un stâlp de curent. Uneori e și luminat"
        },
        {
          answer: "Mall-ul",
          resultText: null,
          reply: "E un singur magazin, dar are și pâine"
        },
        {
          answer: "Parcul Loloiești",
          resultText: null,
          reply: "Poate de data asta îl vedem pe Kevin"
        }
      ]
    },
    {
      id: "Q5",
      type: "choice",
      question: "Te trezești închisă la Fox River. Care e planul?",
      subtitle: null,
      resultLabel: "Plan de evadare",
      options: [
        {
          answer: "Îmi tatuez harta pe spate",
          resultText: "Harta pe spate",
          reply: "Bun plan. Și cum o citești?"
        },
        {
          answer: "Sap un tunel cu lingura de lemn",
          resultText: "Lingura de lemn",
          reply: "Sunt îngrijorat pentru lingură"
        },
        {
          answer: "Nu evadez, dacă Scofield e coleg de celulă",
          resultText: "Nu vrea să evadeze",
          reply: "Nooted"
        }
      ]
    },
    {
      id: "Q6",
      type: "range",
      min: 0,
      max: 100,
      initial: 50,
      question: "Cât de gelos ar trebui să fiu pe Michael Scofield?",
      label: "Trage de cursor, cu sinceritate",
      resultLabel: "Pericolul Scofield",
      exact: {
        "67": "hahaha six-seven"
      },
      bands: [
        {
          from: 0,
          to: 14,
          reply: "Deloc? Suspicios..."
        },
        {
          from: 15,
          to: 39,
          reply: "Puțin. O să încep totuși să desenez planuri pe șervețele."
        },
        {
          from: 40,
          to: 69,
          reply: "Mediu. Îmi caut un tatuaj temporar cu harta Loloieștiului."
        },
        {
          from: 70,
          to: 94,
          reply: "Mult. Dar eu măcar n-am cazier"
        },
        {
          from: 95,
          to: 100,
          reply: "Maxim. Mă rad în cap mâine dimineață."
        }
      ]
    }
  ],
  deliberation: [
    "Numărăm sarmalele…",
    "Sunăm la primăria din Loloiești… nu răspunde nimeni…",
    "Îl întrebăm pe Scofield. Zice că are un plan…",
    "Punem ștampila…"
  ],
  noReplies: [
    "Aici stă „Nu”, sub pază.",
    "„Nu” a evadat prin conductă!",
    "„Nu” are un tatuaj cu planul paginii!",
    "Gardienii îl caută cu câinii. Toți trei, din Loloiești.",
    "„Nu” a fost văzut ultima oară într-o oală cu sarmale.",
    "Scofield a sunat. Zice că „Nu” e elevul lui.",
    "Poți încerca până mâine, „Nu” are condiție fizică."
  ],
  plans: [
    {
      button: "Gătim paste împreună",
      ticket: "paste împreună"
    },
    {
      button: "Maraton Prison Break cu gustări",
      ticket: "maraton Prison Break"
    },
    {
      button: "O cafea și o plimbare lungă",
      ticket: "cafea și plimbare"
    },
    {
      button: "Cină în oraș",
      ticket: "cină în oraș"
    },
    {
      button: "Escape room, antrenament pentru Fox River",
      ticket: "escape room"
    },
    {
      button: "Vin fiert",
      ticket: "vin fiert"
    },
    {
      button: "Film la cinema și popcorn la comun",
      ticket: "film la cinema"
    },
    {
      button: "Bowling",
      ticket: "bowling"
    },
    {
      button: "Seară de jocuri",
      ticket: "seară de jocuri"
    },
    {
      button: "LEGO date",
      ticket: "LEGO date"
    },
    {
      button: "Surprinde-mă tu",
      ticket: "surpriză de la Octavian"
    }
  ],
  calendar: {
    firstSelectable: FIRST_SELECTABLE,
    monthsAhead: 6,
    months: [
      "ianuarie",
      "februarie",
      "martie",
      "aprilie",
      "mai",
      "iunie",
      "iulie",
      "august",
      "septembrie",
      "octombrie",
      "noiembrie",
      "decembrie"
    ],
    weekdaysSundayFirst: [
      "duminică",
      "luni",
      "marți",
      "miercuri",
      "joi",
      "vineri",
      "sâmbătă"
    ],
    weekdayReplies: [
      "Duminică. Ziua oficială a sarmalelor.",
      "Luni? Curajos. Salvezi cea mai grea zi din săptămână.",
      "Marți, trei ceasuri bune.",
      "Miercuri. Mijlocul săptămânii tocmai a devenit partea ei cea mai bună.",
      "Joi, adică vineri mică. Se aprobă.",
      "Vineri. Clasic, elegant, fără greșeală.",
      "Sâmbătă. Tot Loloieștiul e liber."
    ],
    specialDates: {
      "12-24": "În Ajun? Aduc colinde și îmi cer scuze pentru sarmale.",
      "12-25": "De Crăciun! Aduc sarmalele mamei, ca probă la dosar.",
      "12-26": "A doua zi de Crăciun, prima zi de resincronizare.",
      "1-1": "Pe 1 ianuarie. Să începem anul cum trebuie.",
      "2-14": "De Valentine’s Day. Fără presiune, deci."
    }
  },
  ui: {
    documentTitle: "Examenul sarmalelor",
    intro: {
      title: "Miruna, ai fost convocată la un quiz foarte serios",
      text: "Șase întrebări, niciun răspuns greșit. Pregătește-te",
      start: "Sunt pregătită, începem",
      hint: "Psst: renul, cărțile și ceașca se pot apuca și arunca."
    },
    scene: {
      tidy: "Pune totul la loc"
    },
    quiz: {
      counter: "Întrebarea {i} din {n}",
      next: "Mai departe",
      last: "Vreau rezultatul",
      back: "Înapoi"
    },
    deliberation: {
      title: "Comisia deliberează"
    },
    results: {
      title: "Felicitări, {her}! Compatibilitatea noastră este",
      score: "97%",
      text: "Mai e o singură întrebare. Pe asta nu a scris-o comisia, am scris-o eu.",
      next: "Arată-mi întrebarea"
    },
    ask: {
      title: "{her}, mai ieși cu mine la încă o întâlnire?",
      text: "Data trecută a trecut prea repede și mai vreau :)",
      yes: "Da, normal că da",
      no: "Nu"
    },
    plans: {
      title: "A zis da! Loloiești e în sărbătoare",
      text: "Poți bifa mai multe, nu ne grăbește nimeni.",
      next: "Alegem ziua",
      reply2to3: "{n} planuri. Îmi place cum gândești.",
      reply4to10: "{n} planuri. Asta nu mai e o întâlnire, e un sezon întreg.",
      replyAll: "Toate. Scofield însuși n-a avut un plan atât de complet."
    },
    calendar: {
      title: "Când evadăm?",
      empty: "Alege o zi.",
      next: "Vreau biletul",
      back: "Înapoi la planuri",
      previousMonth: "Luna anterioară",
      nextMonth: "Luna următoare",
      weekdayHeads: [
        "L",
        "Ma",
        "Mi",
        "J",
        "V",
        "S",
        "D"
      ]
    },
    ticket: {
      line: "Evadarea e aprobată",
      title: "Bilet pentru două persoane",
      team: [
        "Echipa",
        "{her} și {him}"
      ],
      plan: [
        "Planul",
        "{plans}"
      ],
      when: [
        "Când",
        "{weekday}, {date} {month}, ora o stabilim pe mesaj"
      ],
      valid: [
        "Valabil",
        "și în Loloiești"
      ],
      bubble: "Psss... Nu am avut timp să conectez aplicația la o bază de date, poți să îmi dai un print screen cu biletul :)))",
      again: "Refă quiz-ul"
    }
  }
};
