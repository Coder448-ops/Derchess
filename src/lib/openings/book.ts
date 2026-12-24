/**
 * Opening book — original curated ECO lines (SAN), legally validated by tests.
 * Statistics shown in the explorer come from real platform games only.
 */

export interface OpeningLine {
  eco: string;
  name: string;
  moves: string[]; // SAN main line
  family: string;
  tags?: string[];
}

export const OPENINGS: OpeningLine[] = [
  // ---------- 1.e4 e5 ----------
  { eco: "C50", name: "Italian Game", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4"] },
  { eco: "C53", name: "Giuoco Piano", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3"] },
  { eco: "C51", name: "Evans Gambit", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "b4"] },
  { eco: "C54", name: "Giuoco Piano, Main Line", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d4", "exd4"] },
  { eco: "C60", name: "Ruy Lopez", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5"] },
  { eco: "C68", name: "Ruy Lopez, Morphy Defense", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7"] },
  { eco: "C67", name: "Ruy Lopez, Berlin Defense", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Nxe4"] },
  { eco: "C69", name: "Ruy Lopez, Exchange Variation", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6", "dxc6"] },
  { eco: "C63", name: "Ruy Lopez, Schliemann Defense", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "f5"] },
  { eco: "C44", name: "King's Pawn Game", family: "Open Game", moves: ["e4", "e5"] },
  { eco: "C46", name: "Three Knights Game", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Nc3"] },
  { eco: "C47", name: "Four Knights Game", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "Nc3", "Nf6"] },
  { eco: "C45", name: "Scotch Game", family: "Open Game", moves: ["e4", "e5", "Nf3", "Nc6", "d4", "exd4"] },
  { eco: "C20", name: "King's Pawn Opening", family: "Open Game", moves: ["e4"] },
  { eco: "C21", name: "Center Game", family: "Open Game", moves: ["e4", "e5", "d4"] },
  { eco: "C30", name: "King's Gambit", family: "Open Game", moves: ["e4", "e5", "f4"] },
  { eco: "C33", name: "King's Gambit Accepted", family: "Open Game", moves: ["e4", "e5", "f4", "exf4"] },
  { eco: "C37", name: "King's Gambit, Qiehner Counter", family: "Open Game", moves: ["e4", "e5", "f4", "exf4", "Nf3", "g5", "h4"] },
  { eco: "C25", name: "Vienna Game", family: "Open Game", moves: ["e4", "e5", "Nc3"] },
  { eco: "C27", name: "Vienna Game, Frankenstein-Dracula", family: "Open Game", moves: ["e4", "e5", "Nc3", "Nf6", "Bc4", "Nxe4"] },

  // ---------- 1.e4 c5 (Sicilian) ----------
  { eco: "B20", name: "Sicilian Defense", family: "Sicilian", moves: ["e4", "c5"] },
  { eco: "B21", name: "Sicilian, Smith-Morra-like Grand Prix", family: "Sicilian", moves: ["e4", "c5", "f4"] },
  { eco: "B22", name: "Sicilian, Alapin", family: "Sicilian", moves: ["e4", "c5", "c3"] },
  { eco: "B23", name: "Sicilian, Closed", family: "Sicilian", moves: ["e4", "c5", "Nc3"] },
  { eco: "B27", name: "Sicilian, Open", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4"] },
  { eco: "B30", name: "Sicilian, Rossolimo", family: "Sicilian", moves: ["e4", "c5", "Nf3", "Nc6", "Bb5"] },
  { eco: "B33", name: "Sicilian, Pelikan/Sveshnikov", family: "Sicilian", moves: ["e4", "c5", "Nf3", "Nc6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "e5"] },
  { eco: "B40", name: "Sicilian, French Variation", family: "Sicilian", moves: ["e4", "c5", "Nf3", "e6"] },
  { eco: "B42", name: "Sicilian, Kan", family: "Sicilian", moves: ["e4", "c5", "Nf3", "e6", "d4", "cxd4", "Nxd4", "a6"] },
  { eco: "B46", name: "Sicilian, Taimanov", family: "Sicilian", moves: ["e4", "c5", "Nf3", "e6", "d4", "cxd4", "Nxd4", "Nc6"] },
  { eco: "B50", name: "Sicilian, Modern", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6"] },
  { eco: "B52", name: "Sicilian, Canal-Sokolsky", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "Bd7"] },
  { eco: "B70", name: "Sicilian, Dragon", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6"] },
  { eco: "B76", name: "Sicilian, Dragon, Yugoslav Attack", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6", "Be3", "Bg7", "f3", "O-O", "Qd2", "Nc6"] },
  { eco: "B80", name: "Sicilian, Scheveningen", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "e6"] },
  { eco: "B85", name: "Sicilian, Scheveningen, Classical", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "e6", "Be2", "Be7", "O-O", "O-O"] },
  { eco: "B90", name: "Sicilian, Najdorf", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"] },
  { eco: "B92", name: "Sicilian, Najdorf, English Attack", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Be3", "e5", "Nb3", "Be7", "f3"] },
  { eco: "B97", name: "Sicilian, Najdorf, Poisoned Pawn", family: "Sicilian", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Bg5", "e6", "f4", "Qb6"] },

  // ---------- 1.e4 e6 (French) ----------
  { eco: "C00", name: "French Defense", family: "French", moves: ["e4", "e6"] },
  { eco: "C02", name: "French, Advance", family: "French", moves: ["e4", "e6", "d4", "d5", "e5"] },
  { eco: "C03", name: "French, Tarrasch", family: "French", moves: ["e4", "e6", "d4", "d5", "Nd2"] },
  { eco: "C11", name: "French, Steinitz", family: "French", moves: ["e4", "e6", "d4", "d5", "Nc3", "Nf6", "Bg5", "Be7", "e5"] },
  { eco: "C15", name: "French, Winawer", family: "French", moves: ["e4", "e6", "d4", "d5", "Nc3", "Bb4"] },
  { eco: "C16", name: "French, Winawer, Poisoned Pawn", family: "French", moves: ["e4", "e6", "d4", "d5", "Nc3", "Bb4", "e5", "c5", "a3", "Bxc3+", "bxc3", "Ne7"] },
  { eco: "C18", name: "French, Classical", family: "French", moves: ["e4", "e6", "d4", "d5", "Nc3", "Nf6", "Bg5", "Be7"] },
  { eco: "C10", name: "French, Rubinstein", family: "French", moves: ["e4", "e6", "d4", "d5", "Nc3", "dxe4"] },

  // ---------- 1.e4 c6 (Caro-Kann) ----------
  { eco: "B10", name: "Caro-Kann Defense", family: "Caro-Kann", moves: ["e4", "c6"] },
  { eco: "B12", name: "Caro-Kann, Advance", family: "Caro-Kann", moves: ["e4", "c6", "d4", "d5", "e5"] },
  { eco: "B15", name: "Caro-Kann, Karpov/Spassky", family: "Caro-Kann", moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4"] },
  { eco: "B17", name: "Caro-Kann, Classical", family: "Caro-Kann", moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6"] },
  { eco: "B18", name: "Caro-Kann, Classical, Main Line", family: "Caro-Kann", moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6", "h4", "h6", "Nf3", "Nd7"] },
  { eco: "B13", name: "Caro-Kann, Exchange", family: "Caro-Kann", moves: ["e4", "c6", "d4", "d5", "exd5", "cxd5"] },
  { eco: "B11", name: "Caro-Kann, Two Knights", family: "Caro-Kann", moves: ["e4", "c6", "Nc3", "d5", "Nf3"] },

  // ---------- 1.d4 d5 (Queen's Pawn / QGD) ----------
  { eco: "D00", name: "Queen's Pawn Game", family: "Queen's Pawn", moves: ["d4", "d5"] },
  { eco: "D02", name: "London System", family: "Queen's Pawn", moves: ["d4", "d5", "Nf3", "Nf6", "Bf4"] },
  { eco: "D06", name: "Queen's Gambit", family: "Queen's Gambit", moves: ["d4", "d5", "c4"] },
  { eco: "D07", name: "Queen's Gambit Declined, Chigorin", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "Nc6"] },
  { eco: "D20", name: "Queen's Gambit Accepted", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "dxc4"] },
  { eco: "D30", name: "Queen's Gambit Declined", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "e6"] },
  { eco: "D35", name: "QGD, Orthodox Defense", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "cxd5", "exd5"] },
  { eco: "D37", name: "QGD, 4.Bf4 Variation", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Nf3", "Be7", "Bf4"] },
  { eco: "D38", name: "QGD, Ragozin", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Nf3", "Nbd7", "Bf4"] },
  { eco: "D43", name: "QGD, Semi-Slav", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "e6"] },
  { eco: "D15", name: "Slav Defense", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "c6"] },
  { eco: "D17", name: "Slav, Main Line", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "dxc4", "a4"] },
  { eco: "D23", name: "Queen's Gambit Accepted, Main Line", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "dxc4", "Nf3", "Nf6", "Nc3", "a6"] },
  { eco: "D32", name: "Tarrasch Defense", family: "Queen's Gambit", moves: ["d4", "d5", "c4", "e6", "Nc3", "c5"] },

  // ---------- 1.d4 Nf6 (Indian) ----------
  { eco: "E00", name: "Queen's Pawn Game, Indian Setup", family: "Indian", moves: ["d4", "Nf6"] },
  { eco: "E06", name: "Catalan Opening", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "g3"] },
  { eco: "E10", name: "Queen's Pawn Game", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "Nf3"] },
  { eco: "E12", name: "Queen's Indian Defense", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "Nf3", "b6"] },
  { eco: "E20", name: "Nimzo-Indian Defense", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4"] },
  { eco: "E21", name: "Nimzo-Indian, Three Knights", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4", "Nf3"] },
  { eco: "E25", name: "Nimzo-Indian, Sämisch", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4", "a3", "Bxc3+", "bxc3"] },
  { eco: "E32", name: "Nimzo-Indian, Classical", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4", "Qc2", "O-O"] },
  { eco: "E60", name: "King's Indian Defense", family: "King's Indian", moves: ["d4", "Nf6", "c4", "g6"] },
  { eco: "E63", name: "King's Indian, Classical", family: "King's Indian", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5", "O-O", "Nc6"] },
  { eco: "E70", name: "King's Indian, Averbakh", family: "King's Indian", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Be2", "O-O", "Bg5"] },
  { eco: "E76", name: "King's Indian, Four Pawns Attack", family: "King's Indian", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "f4"] },
  { eco: "E81", name: "King's Indian, Sämisch", family: "King's Indian", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "f3", "O-O"] },
  { eco: "E97", name: "King's Indian, Mar del Plata", family: "King's Indian", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5", "O-O", "Nc6", "d5", "Ne7"] },
  { eco: "A45", name: "Indian Game", family: "Indian", moves: ["d4", "Nf6"] },
  { eco: "A46", name: "London System, Indian", family: "London", moves: ["d4", "Nf6", "Nf3", "e6", "Bf4"] },
  { eco: "A47", name: "Queen's Indian Setup", family: "Indian", moves: ["d4", "Nf6", "Nf3", "b6"] },
  { eco: "A50", name: "Indian Game, King's Pawn", family: "Indian", moves: ["d4", "Nf6", "c4"] },
  { eco: "A53", name: "Old Indian Defense", family: "Indian", moves: ["d4", "Nf6", "c4", "d6", "Nc3", "e5"] },
  { eco: "A56", name: "Benoni Defense", family: "Indian", moves: ["d4", "Nf6", "c4", "c5", "d5", "e6"] },
  { eco: "A57", name: "Benko Gambit", family: "Indian", moves: ["d4", "Nf6", "c4", "c5", "d5", "b5"] },
  { eco: "A58", name: "Benko Gambit, Accepted", family: "Indian", moves: ["d4", "Nf6", "c4", "c5", "d5", "b5", "cxb5", "a6"] },

  // ---------- 1.c4 (English) ----------
  { eco: "A10", name: "English Opening", family: "English", moves: ["c4"] },
  { eco: "A13", name: "English, Reversed Berlin", family: "English", moves: ["c4", "e6"] },
  { eco: "A15", name: "English, Kramnik-ish", family: "English", moves: ["c4", "Nf6"] },
  { eco: "A20", name: "English Opening", family: "English", moves: ["c4", "e5"] },
  { eco: "A22", name: "English, Sicilian Reversed", family: "English", moves: ["c4", "e5", "Nc3", "Nf6"] },
  { eco: "A25", name: "English, Sicilian Reversed, Grand Prix", family: "English", moves: ["c4", "e5", "Nc3", "Nf6", "Nf3", "Nc6", "g3"] },
  { eco: "A28", name: "English, Four Knights", family: "English", moves: ["c4", "e5", "Nc3", "Nf6", "Nf3", "Nc6"] },
  { eco: "A29", name: "English, Four Knights, Kingside Fianchetto", family: "English", moves: ["c4", "e5", "Nc3", "Nf6", "Nf3", "Nc6", "g3", "Bb4"] },
  { eco: "A30", name: "English, Symmetrical", family: "English", moves: ["c4", "c5"] },
  { eco: "A34", name: "English, Symmetrical, Three Knights", family: "English", moves: ["c4", "c5", "Nc3", "Nc6", "Nf3"] },
  { eco: "A36", name: "English, Symmetrical, Botvinnik", family: "English", moves: ["c4", "c5", "Nc3", "Nc6", "g3", "g6", "Bg2", "Bg7"] },
  { eco: "A40", name: "Queen's Pawn Opening", family: "Misc", moves: ["d4"] },
  { eco: "A42", name: "Sicilian Defense, Modern", family: "Misc", moves: ["d4", "c5"] },
  { eco: "A43", name: "Old Benoni", family: "Misc", moves: ["d4", "c5", "d5"] },
  { eco: "A49", name: "King's Indian Attack", family: "Misc", moves: ["Nf3", "d5", "g3"] },

  // ---------- 1.e4 d5 (Scandinavian) ----------
  { eco: "B01", name: "Scandinavian Defense", family: "Scandinavian", moves: ["e4", "d5"] },
  { eco: "B01", name: "Scandinavian, Main Line", family: "Scandinavian", moves: ["e4", "d5", "exd5", "Qxd5", "Nc3"] },
  { eco: "B01", name: "Scandinavian, Pyrrhic Draw-ish", family: "Scandinavian", moves: ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5", "d4", "Nf6", "Nf3", "Bf5"] },
  { eco: "B01", name: "Scandinavian, Geller", family: "Scandinavian", moves: ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qd6"] },

  // ---------- 1.e4 Nf6 (Alekhine) ----------
  { eco: "B02", name: "Alekhine Defense", family: "Alekhine", moves: ["e4", "Nf6"] },
  { eco: "B04", name: "Alekhine, Modern", family: "Alekhine", moves: ["e4", "Nf6", "e5", "Nd5", "d4", "d6", "Nf3"] },
  { eco: "B05", name: "Alekhine, Four Pawns", family: "Alekhine", moves: ["e4", "Nf6", "e5", "Nd5", "d4", "d6", "c4", "Nb6"] },

  // ---------- 1.e4 g6 (Modern/Pirc) ----------
  { eco: "B06", name: "Modern Defense", family: "Modern", moves: ["e4", "g6", "d4", "Bg7", "Nc3", "d6"] },
  { eco: "B07", name: "Pirc Defense", family: "Pirc", moves: ["e4", "d6", "d4", "Nf6", "Nc3", "g6"] },
  { eco: "B09", name: "Pirc, Austrian Attack", family: "Pirc", moves: ["e4", "d6", "d4", "Nf6", "Nc3", "g6", "f4"] },

  // ---------- flank / misc ----------
  { eco: "A00", name: "Irregular Opening", family: "Misc", moves: ["a3"] },
  { eco: "A04", name: "Retic Opening", family: "Misc", moves: ["Nf3"] },
  { eco: "A05", name: "Retic, Italian-ish", family: "Misc", moves: ["Nf3", "Nf6", "g3"] },
  { eco: "A07", name: "King's Indian Attack", family: "Misc", moves: ["Nf3", "d5", "g3", "Nf6", "Bg2"] },
  { eco: "A11", name: "Catalan Opening", family: "Catalan", moves: ["c4", "e6", "g3", "d5"] },
  { eco: "A17", name: "English, Neurosi", family: "English", moves: ["c4", "Nf6", "Nc3", "e6"] },
  { eco: "A46", name: "London System", family: "London", moves: ["d4", "Nf6", "Nf3", "e6", "Bf4", "d5", "e3", "c5"] },
  { eco: "A80", name: "Dutch Defense", family: "Dutch", moves: ["d4", "f5"] },
  { eco: "A84", name: "Dutch, Classical", family: "Dutch", moves: ["d4", "f5", "c4", "Nf6", "Nc3", "e6"] },
  { eco: "A90", name: "Dutch, Leningrad", family: "Dutch", moves: ["d4", "f5", "Nf3", "Nf6", "g3", "g6", "Bg2", "Bg7"] },
  { eco: "B00", name: "King's Pawn Opening", family: "Misc", moves: ["e4"] },
  { eco: "B19", name: "Caro-Kann, Smyslov", family: "Caro-Kann", moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6", "h4", "h6", "Nf3", "Nd7", "h5"] },
  { eco: "C13", name: "French, Alapin", family: "French", moves: ["e4", "e6", "d4", "d5", "Nc3", "Nf6", "Bg5", "Be7", "e5", "Nfd7"] },
  { eco: "C19", name: "French, Steinitz, Modern", family: "French", moves: ["e4", "e6", "d4", "d5", "Nc3", "Nf6", "Bg5", "Be7", "e5", "Nfd7", "Bxe7", "Qxe7"] },
  { eco: "D94", name: "Gruenfeld Defense", family: "Gruenfeld", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "d5"] },
  { eco: "D95", name: "Gruenfeld, Exchange", family: "Gruenfeld", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "d5", "cxd5", "Nxd5"] },
  { eco: "E10", name: "Queen's Pawn Game vs Indian", family: "Indian", moves: ["d4", "Nf6", "c4", "e6", "Nf3", "d5"] },
];

/** Match a move list (SAN) against the book; returns the deepest matching line. */
export function matchOpening(sans: string[]): { name: string | null; eco: string | null } {
  let best: OpeningLine | null = null;
  let bestLen = 0;
  for (const line of OPENINGS) {
    if (line.moves.length <= bestLen) continue;
    if (line.moves.length > sans.length) continue;
    let ok = true;
    for (let i = 0; i < line.moves.length; i++) {
      if (line.moves[i] !== sans[i]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      best = line;
      bestLen = line.moves.length;
    }
  }
  return { name: best?.name ?? null, eco: best?.eco ?? null };
}

/** All lines that share a family/name prefix — for explorer listings. */
export function openingsList(): Array<{
  eco: string;
  name: string;
  family: string;
  moves: string[];
  depth: number;
}> {
  return OPENINGS.map((o) => ({
    eco: o.eco,
    name: o.name,
    family: o.family,
    moves: o.moves,
    depth: o.moves.length,
  }));
}
