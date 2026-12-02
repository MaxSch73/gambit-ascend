// Compact, zero-DOM ECO chess opening recognizer derived from lichess-org/chess-openings (CC0 Public Domain).
// Matches standard coordinate move prefixes from the initial board, stopping immediately at the first
// Gambit-Ascend ability or non-standard / off-book move, and returns the deepest matched opening.

import { sqName, type Action } from '../core/chess.ts';

export interface OpeningInfo {
  eco: string;
  name: { de: string; en: string };
}

type RawOpening = readonly [uciMoves: string, eco: string, de: string, en: string];

export const OPENING_BOOK: readonly RawOpening[] = [
  ["e2e4", "B00", "Königsbauernspiel", "King's Pawn Game"],
  ["d2d4", "A40", "Damenbauernspiel", "Queen's Pawn Game"],
  ["c2c4", "A10", "Englische Eröffnung", "English Opening"],
  ["g1f3", "A04", "Zukertort-Eröffnung", "Zukertort Opening"],
  ["g2g3", "A00", "Königsfianchetto", "Hungarian Opening"],
  ["b2b3", "A01", "Nimzo-Larsen-Angriff", "Nimzo-Larsen Attack"],
  ["f2f4", "A02", "Bird-Eröffnung", "Bird Opening"],
  ["b1c3", "A00", "Dunst-Eröffnung", "Dunst Opening"],
  ["b2b4", "A00", "Polnische Eröffnung", "Polish Opening"],
  ["e2e3", "A00", "Van't-Kruijs-Eröffnung", "Van't Kruijs Opening"],
  ["d2d3", "A00", "Mieses-Eröffnung", "Mieses Opening"],
  ["c2c3", "A00", "Saragossa-Eröffnung", "Saragossa Opening"],
  ["a2a3", "A00", "Anderssen-Eröffnung", "Anderssen's Opening"],
  ["a2a4", "A00", "Ware-Eröffnung", "Ware Opening"],
  ["g2g4", "A00", "Grob-Angriff", "Grob Opening"],
  ["h2h3", "A00", "Clemenz-Eröffnung", "Clemenz Opening"],
  ["h2h4", "A00", "Kádas-Eröffnung", "Kádas Opening"],
  ["f2f3", "A00", "Barnes-Eröffnung", "Barnes Opening"],
  ["b1a3", "A00", "Natrium-Angriff", "Sodium Attack"],
  ["g1h3", "A00", "Amar-Eröffnung", "Amar Opening"],
  ["f2f3 e7e5 g2g4 d8h4", "A00", "Narrenmatt", "Fool's Mate"],
  ["e2e4 e7e5", "C20", "Offenes Spiel", "King's Pawn Game"],
  ["e2e4 e7e5 e1e2", "C20", "Bongcloud-Angriff", "Bongcloud Attack"],
  ["e2e4 e7e5 d1h5", "C20", "Ausflugs-Dame", "Wayward Queen Attack"],
  ["e2e4 e7e5 d1h5 b8c6 f1c4", "C20", "Schäfermatt-Angriff", "Scholar's Mate Threat"],
  ["e2e4 e7e5 d2d4", "C20", "Mittelgambit", "Center Game"],
  ["e2e4 e7e5 d2d4 e5d4 d1d4", "C21", "Mittelgambit", "Center Game"],
  ["e2e4 e7e5 d2d4 e5d4 c2c3", "C21", "Nordisches Gambit", "Danish Gambit"],
  ["e2e4 e7e5 d2d4 e5d4 c2c3 d4c3 f1c4", "C21", "Angenommenes Nordisches Gambit", "Danish Gambit Accepted"],
  ["e2e4 e7e5 f1c4", "C23", "Läuferspiel", "Bishop's Opening"],
  ["e2e4 e7e5 f1c4 g8f6", "C24", "Läuferspiel: Berliner Verteidigung", "Bishop's Opening: Berlin Defense"],
  ["e2e4 e7e5 f1c4 b8c6 d1h5", "C23", "Schäfermatt-Angriff", "Scholar's Mate Threat"],
  ["e2e4 e7e5 f1c4 b8c6 g1f3", "C50", "Italienische Partie", "Italian Game"],
  ["e2e4 e7e5 b1c3", "C25", "Wiener Partie", "Vienna Game"],
  ["e2e4 e7e5 b1c3 g8f6", "C26", "Wiener Partie: Falkbeer-Variante", "Vienna Game: Falkbeer Variation"],
  ["e2e4 e7e5 b1c3 g8f6 f2f4", "C29", "Wiener Gambit", "Vienna Gambit"],
  ["e2e4 e7e5 b1c3 b8c6", "C25", "Wiener Partie: Max-Lange-Verteidigung", "Vienna Game: Max Lange Defense"],
  ["e2e4 e7e5 b1c3 b8c6 f2f4", "C25", "Wiener Gambit", "Vienna Gambit"],
  ["e2e4 e7e5 f2f4", "C30", "Königsgambit", "King's Gambit"],
  ["e2e4 e7e5 f2f4 e5f4", "C33", "Angenommenes Königsgambit", "King's Gambit Accepted"],
  ["e2e4 e7e5 f2f4 e5f4 g1f3", "C34", "Königsspringergambit", "King's Knight's Gambit"],
  ["e2e4 e7e5 f2f4 e5f4 f1c4", "C33", "Läufergambit", "Bishop's Gambit"],
  ["e2e4 e7e5 f2f4 f8c5", "C30", "Abgelehntes Königsgambit", "King's Gambit Declined: Classical Variation"],
  ["e2e4 e7e5 f2f4 d7d5", "C31", "Falkbeer-Gegengambit", "King's Gambit Declined: Falkbeer Countergambit"],
  ["e2e4 e7e5 g1f3", "C40", "Königsspringerspiel", "King's Knight Opening"],
  ["e2e4 e7e5 g1f3 f7f5", "C40", "Lettisches Gambit", "Latvian Gambit"],
  ["e2e4 e7e5 g1f3 d7d5", "C40", "Elefantengambit", "Elephant Gambit"],
  ["e2e4 e7e5 g1f3 d7d6", "C41", "Philidor-Verteidigung", "Philidor Defense"],
  ["e2e4 e7e5 g1f3 d7d6 d2d4", "C41", "Philidor-Verteidigung", "Philidor Defense"],
  ["e2e4 e7e5 g1f3 g8f6", "C42", "Russische Verteidigung", "Russian Game"],
  ["e2e4 e7e5 g1f3 g8f6 f3e5 b8c6", "C42", "Stafford-Gambit", "Russian Game: Stafford Gambit"],
  ["e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4", "C42", "Russische Verteidigung: Klassisch", "Russian Game: Classical Attack"],
  ["e2e4 e7e5 g1f3 g8f6 d2d4", "C43", "Russische Verteidigung: Steinitz-Angriff", "Russian Game: Modern Attack"],
  ["e2e4 e7e5 g1f3 b8c6", "C44", "Königsspringerspiel", "King's Knight Opening: Normal Variation"],
  ["e2e4 e7e5 g1f3 b8c6 c2c3", "C44", "Ponziani-Eröffnung", "Ponziani Opening"],
  ["e2e4 e7e5 g1f3 b8c6 d2d4", "C44", "Schottische Partie", "Scotch Game"],
  ["e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4", "C45", "Schottische Partie", "Scotch Game"],
  ["e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f1c4", "C44", "Schottisches Gambit", "Scotch Gambit"],
  ["e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 c2c3", "C44", "Göring-Gambit", "Göring Gambit"],
  ["e2e4 e7e5 g1f3 b8c6 b1c3", "C46", "Dreispringerspiel", "Three Knights Opening"],
  ["e2e4 e7e5 g1f3 b8c6 b1c3 g8f6", "C47", "Vierspringerspiel", "Four Knights Game"],
  ["e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f3e5", "C47", "Halloween-Gambit", "Four Knights Game: Halloween Gambit"],
  ["e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1b5", "C48", "Vierspringerspiel: Spanische Variante", "Four Knights Game: Spanish Variation"],
  ["e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 d2d4", "C47", "Vierspringerspiel: Schottische Variante", "Four Knights Game: Scotch Variation"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4", "C50", "Italienische Partie", "Italian Game"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 d7d6", "C50", "Ungarische Verteidigung", "Italian Game: Hungarian Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 f8c5", "C50", "Italienische Partie: Giuoco Piano", "Italian Game: Giuoco Piano"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3", "C50", "Italienische Partie: Giuoco Pianissimo", "Italian Game: Giuoco Pianissimo"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6", "C50", "Italienische Partie: Giuoco Piano", "Italian Game: Giuoco Piano"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4", "C51", "Evans-Gambit", "Evans Gambit"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4", "C51", "Angenommenes Evans-Gambit", "Evans Gambit Accepted"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3", "C53", "Italienische Partie: Klassische Variante", "Italian Game: Classical Variation"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4", "C54", "Italienische Partie: Zentrumsangriff", "Italian Game: Center Attack"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 g8f6", "C55", "Zweispringerspiel im Nachzuge", "Italian Game: Two Knights Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3", "C55", "Zweispringerspiel: Moderne Variante", "Two Knights Defense: Modern Bishop's Opening"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5", "C57", "Zweispringerspiel: Springerangriff", "Two Knights Defense: Knight Attack"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5", "C58", "Zweispringerspiel: Polerio-Verteidigung", "Two Knights Defense: Polerio Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7", "C57", "Fried-Liver-Angriff", "Italian Game: Fried Liver Attack"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5", "C60", "Spanische Partie", "Ruy Lopez"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 d7d6", "C62", "Spanisch: Steinitz-Verteidigung", "Ruy Lopez: Steinitz Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 f7f5", "C63", "Spanisch: Jänisch-Gambit", "Ruy Lopez: Schliemann Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 f8c5", "C64", "Spanisch: Klassische Verteidigung", "Ruy Lopez: Classical Variation"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 g8f6", "C65", "Spanisch: Berliner Verteidigung", "Ruy Lopez: Berlin Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4", "C67", "Spanisch: Offene Berliner Verteidigung", "Ruy Lopez: Berlin Defense, Rio Gambit Accepted"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 a7a6", "C70", "Spanisch: Morphy-Verteidigung", "Ruy Lopez: Morphy Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6", "C68", "Spanisch: Abtauschvariante", "Ruy Lopez: Exchange Variation"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4", "C70", "Spanisch: Morphy-Verteidigung", "Ruy Lopez: Morphy Defense"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f6e4", "C80", "Offener Spanier", "Ruy Lopez: Open"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7", "C84", "Geschlossener Spanier", "Ruy Lopez: Closed"],
  ["e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 e8g8 c2c3 d7d5", "C89", "Spanisch: Marshall-Angriff", "Ruy Lopez: Marshall Attack"],
  ["e2e4 c7c5", "B20", "Sizilianische Verteidigung", "Sicilian Defense"],
  ["e2e4 c7c5 f1c4", "B20", "Sizilianisch: Bowdler-Angriff", "Sicilian Defense: Bowdler Attack"],
  ["e2e4 c7c5 f2f4", "B21", "Sizilianisch: Grand-Prix-Angriff", "Sicilian Defense: McDonnell Attack"],
  ["e2e4 c7c5 b1c3 b8c6 f2f4", "B23", "Sizilianisch: Grand-Prix-Angriff", "Sicilian Defense: Grand Prix Attack"],
  ["e2e4 c7c5 d2d4", "B21", "Sizilianisch: Morra-Gambit", "Sicilian Defense: Smith-Morra Gambit"],
  ["e2e4 c7c5 d2d4 c5d4 c2c3", "B21", "Sizilianisch: Morra-Gambit", "Sicilian Defense: Smith-Morra Gambit"],
  ["e2e4 c7c5 c2c3", "B22", "Sizilianisch: Alapin-Variante", "Sicilian Defense: Alapin Variation"],
  ["e2e4 c7c5 b1c3", "B23", "Geschlossener Sizilianer", "Sicilian Defense: Closed"],
  ["e2e4 c7c5 g1f3", "B27", "Sizilianische Verteidigung", "Sicilian Defense"],
  ["e2e4 c7c5 g1f3 g7g6", "B27", "Sizilianisch: Hyperbeschleunigter Drache", "Sicilian Defense: Hyperaccelerated Dragon"],
  ["e2e4 c7c5 g1f3 b8c6 f1b5", "B30", "Sizilianisch: Rossolimo-Variante", "Sicilian Defense: Nyezhmetdinov-Rossolimo Attack"],
  ["e2e4 c7c5 g1f3 d7d6 f1b5", "B51", "Sizilianisch: Moskauer Variante", "Sicilian Defense: Moscow Variation"],
  ["e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4", "B54", "Offener Sizilianer", "Sicilian Defense: Open"],
  ["e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6", "B90", "Sizilianisch: Najdorf-Variante", "Sicilian Defense: Najdorf Variation"],
  ["e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6", "B70", "Sizilianisch: Drachenvariante", "Sicilian Defense: Dragon Variation"],
  ["e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e6", "B80", "Sizilianisch: Scheveninger Variante", "Sicilian Defense: Scheveningen Variation"],
  ["e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 b8c6", "B56", "Sizilianisch: Klassische Variante", "Sicilian Defense: Classical Variation"],
  ["e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5", "B33", "Sizilianisch: Sweschnikow-Variante", "Sicilian Defense: Sveshnikov Variation"],
  ["e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6", "B32", "Sizilianisch: Beschleunigter Drache", "Sicilian Defense: Accelerated Dragon"],
  ["e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6", "B41", "Sizilianisch: Kan-Variante", "Sicilian Defense: Kan Variation"],
  ["e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6", "B44", "Sizilianisch: Taimanow-Variante", "Sicilian Defense: Taimanov Variation"],
  ["e2e4 e7e6", "C00", "Französische Verteidigung", "French Defense"],
  ["e2e4 e7e6 d2d4 d7d5", "C00", "Französische Verteidigung", "French Defense"],
  ["e2e4 e7e6 d2d4 d7d5 e4d5", "C01", "Französisch: Abtauschvariante", "French Defense: Exchange Variation"],
  ["e2e4 e7e6 d2d4 d7d5 e4e5", "C02", "Französisch: Vorstoßvariante", "French Defense: Advance Variation"],
  ["e2e4 e7e6 d2d4 d7d5 b1d2", "C03", "Französisch: Tarrasch-Variante", "French Defense: Tarrasch Variation"],
  ["e2e4 e7e6 d2d4 d7d5 b1c3", "C10", "Französisch: Hauptvariante (3. Sc3)", "French Defense: Paulsen Variation"],
  ["e2e4 e7e6 d2d4 d7d5 b1c3 g8f6", "C11", "Französisch: Klassische Variante", "French Defense: Classical Variation"],
  ["e2e4 e7e6 d2d4 d7d5 b1c3 f8b4", "C15", "Französisch: Winawer-Variante", "French Defense: Winawer Variation"],
  ["e2e4 c7c6", "B10", "Caro-Kann-Verteidigung", "Caro-Kann Defense"],
  ["e2e4 c7c6 b1c3 d7d5 g1f3", "B10", "Caro-Kann: Zweispringer-Variante", "Caro-Kann Defense: Two Knights Attack"],
  ["e2e4 c7c6 c2c4", "B10", "Caro-Kann: Beschleunigter Panow-Angriff", "Caro-Kann Defense: Accelerated Panov Attack"],
  ["e2e4 c7c6 d2d4 d7d5", "B12", "Caro-Kann-Verteidigung", "Caro-Kann Defense"],
  ["e2e4 c7c6 d2d4 d7d5 e4e5", "B12", "Caro-Kann: Vorstoßvariante", "Caro-Kann Defense: Advance Variation"],
  ["e2e4 c7c6 d2d4 d7d5 f2f3", "B12", "Caro-Kann: Fantasy-Variante", "Caro-Kann Defense: Fantasy Variation"],
  ["e2e4 c7c6 d2d4 d7d5 e4d5", "B13", "Caro-Kann: Abtauschvariante", "Caro-Kann Defense: Exchange Variation"],
  ["e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 c2c4", "B13", "Caro-Kann: Panow-Angriff", "Caro-Kann Defense: Panov Attack"],
  ["e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5", "B18", "Caro-Kann: Klassische Variante", "Caro-Kann Defense: Classical Variation"],
  ["e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6 e4f6 e7f6", "B15", "Caro-Kann: Tartakower-Variante", "Caro-Kann Defense: Tartakower Variation"],
  ["e2e4 d7d5", "B01", "Skandinavische Verteidigung", "Scandinavian Defense"],
  ["e2e4 d7d5 e4d5 d8d5", "B01", "Skandinavisch: Hauptvariante (2... Dxd5)", "Scandinavian Defense: Mieses-Kotrč Variation"],
  ["e2e4 d7d5 e4d5 g8f6", "B01", "Skandinavisch: Moderne Variante", "Scandinavian Defense: Modern Variation"],
  ["e2e4 d7d6", "B00", "Pirc-Ufimzew-Verteidigung", "Pirc Defense"],
  ["e2e4 d7d6 d2d4 g8f6 b1c3 g7g6", "B07", "Pirc-Ufimzew-Verteidigung", "Pirc Defense"],
  ["e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4", "B09", "Pirc-Ufimzew: Drei-Bauern-Angriff", "Pirc Defense: Austrian Attack"],
  ["e2e4 g7g6", "B06", "Moderne Verteidigung", "Modern Defense"],
  ["e2e4 g8f6", "B02", "Aljechin-Verteidigung", "Alekhine Defense"],
  ["e2e4 g8f6 e4e5 f6d5", "B02", "Aljechin-Verteidigung", "Alekhine Defense"],
  ["e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 c2c4 d5b6 f2f4", "B03", "Aljechin: Vierbauernangriff", "Alekhine Defense: Four Pawns Attack"],
  ["e2e4 b8c6", "B00", "Nimzowitsch-Verteidigung", "Nimzowitsch Defense"],
  ["e2e4 b7b6", "B00", "Owen-Verteidigung", "Owen Defense"],
  ["d2d4 d7d5", "D00", "Geschlossenes Spiel", "Queen's Pawn Game"],
  ["d2d4 d7d5 c1f4", "D00", "Londoner System", "Accelerated London System"],
  ["d2d4 d7d5 g1f3 g8f6 c1f4", "D02", "Londoner System", "London System"],
  ["d2d4 d7d5 g1f3 g8f6 e2e3", "D04", "Colle-System", "Colle System"],
  ["d2d4 d7d5 b1c3 g8f6 c1f4", "D01", "Jobava-London-System", "Rapport-Jobava System"],
  ["d2d4 d7d5 g1f3 g8f6 c1g5", "D03", "Torre-Angriff", "Torre Attack"],
  ["d2d4 d7d5 e2e4", "D00", "Blackmar-Diemer-Gambit", "Blackmar-Diemer Gambit"],
  ["d2d4 d7d5 c2c4", "D06", "Damengambit", "Queen's Gambit"],
  ["d2d4 d7d5 c2c4 d5c4", "D20", "Angenommenes Damengambit", "Queen's Gambit Accepted"],
  ["d2d4 d7d5 c2c4 e7e6", "D30", "Damengambit abgelehnt", "Queen's Gambit Declined"],
  ["d2d4 d7d5 c2c4 e7e6 b1c3 g8f6", "D35", "Damengambit abgelehnt", "Queen's Gambit Declined"],
  ["d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7", "D53", "Damengambit: Orthodoxe Verteidigung", "Queen's Gambit Declined: Orthodox Defense"],
  ["d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5", "D35", "Damengambit: Abtauschvariante", "Queen's Gambit Declined: Exchange Variation"],
  ["d2d4 d7d5 c2c4 e7e6 b1c3 c7c5", "D32", "Tarrasch-Verteidigung", "Tarrasch Defense"],
  ["d2d4 d7d5 c2c4 e7e5", "D08", "Albins Gegengambit", "Albin Countergambit"],
  ["d2d4 d7d5 c2c4 b8c6", "D07", "Tschigorin-Verteidigung", "Chigorin Defense"],
  ["d2d4 d7d5 c2c4 c8f5", "D06", "Baltische Verteidigung", "Queen's Gambit Declined: Baltic Defense"],
  ["d2d4 d7d5 c2c4 c7c6", "D10", "Slawische Verteidigung", "Slav Defense"],
  ["d2d4 d7d5 c2c4 c7c6 g1f3 g8f6", "D11", "Slawische Verteidigung", "Slav Defense"],
  ["d2d4 d7d5 c2c4 c7c6 c4d5 c6d5", "D13", "Slawisch: Abtauschvariante", "Slav Defense: Exchange Variation"],
  ["d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 e7e6", "D43", "Halbslawische Verteidigung", "Semi-Slav Defense"],
  ["d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4", "D15", "Slawische Hauptvariante", "Slav Defense"],
  ["d2d4 d7d5 c2c4 e7e6 g1f3 g8f6 g2g3", "E00", "Katalanisch", "Catalan Opening"],
  ["d2d4 g8f6 c2c4 e7e6 g2g3", "E00", "Katalanisch", "Catalan Opening"],
  ["d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2", "E01", "Katalanisch", "Catalan Opening: Closed"],
  ["d2d4 e7e5", "A40", "Englund-Gambit", "Englund Gambit"],
  ["d2d4 f7f5", "A80", "Holländische Verteidigung", "Dutch Defense"],
  ["d2d4 f7f5 e2e4", "A82", "Holländisch: Staunton-Gambit", "Dutch Defense: Staunton Gambit"],
  ["d2d4 f7f5 g2g3 g8f6 f1g2 g7g6", "A81", "Holländisch: Leningrader System", "Dutch Defense: Leningrad Variation"],
  ["d2d4 f7f5 g2g3 g8f6 f1g2 e7e6 g1f3 d7d5", "A90", "Holländisch: Stonewall", "Dutch Defense: Stonewall"],
  ["d2d4 c7c5", "A43", "Alt-Benoni-Verteidigung", "Old Benoni Defense"],
  ["d2d4 e7e6", "A40", "Horwitz-Verteidigung", "Horwitz Defense"],
  ["d2d4 d7d6", "A41", "Altindische Eröffnung", "Queen's Pawn Game"],
  ["d2d4 g7g6", "A40", "Moderne Verteidigung", "Modern Defense"],
  ["d2d4 g8f6", "A45", "Indische Verteidigung", "Indian Defense"],
  ["d2d4 g8f6 c1g5", "A45", "Trompowsky-Angriff", "Trompowsky Attack"],
  ["d2d4 g8f6 c1f4", "A45", "Londoner System", "Accelerated London System"],
  ["d2d4 g8f6 g1f3 d7d5 c1f4", "D02", "Londoner System", "London System"],
  ["d2d4 g8f6 g1f3 e7e6 c1f4", "A46", "Londoner System", "London System"],
  ["d2d4 g8f6 g1f3 g7g6 c1f4", "A48", "Londoner System", "London System"],
  ["d2d4 g8f6 g1f3 e7e6 c1g5", "A46", "Torre-Angriff", "Torre Attack"],
  ["d2d4 g8f6 c2c4", "A50", "Indische Verteidigung", "Indian Defense"],
  ["d2d4 g8f6 c2c4 e7e5", "A51", "Budapester Gambit", "Budapest Defense"],
  ["d2d4 g8f6 c2c4 d7d6", "A53", "Altindische Verteidigung", "Old Indian Defense"],
  ["d2d4 g8f6 c2c4 c7c5", "A56", "Benoni-Verteidigung", "Benoni Defense"],
  ["d2d4 g8f6 c2c4 c7c5 d4d5 b7b5", "A57", "Wolga-Gambit (Benkö-Gambit)", "Benko Gambit"],
  ["d2d4 g8f6 c2c4 c7c5 d4d5 e7e6", "A60", "Modernes Benoni", "Modern Benoni"],
  ["d2d4 g8f6 c2c4 g7g6", "E60", "Königsindische Verteidigung", "King's Indian Defense"],
  ["d2d4 g8f6 c2c4 g7g6 b1c3 d7d5", "D80", "Grünfeld-Indisch", "Grünfeld Defense"],
  ["d2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4", "D85", "Grünfeld-Indisch: Abtauschvariante", "Grünfeld Defense: Exchange Variation"],
  ["d2d4 g8f6 c2c4 g7g6 b1c3 f8g7", "E61", "Königsindische Verteidigung", "King's Indian Defense"],
  ["d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6", "E70", "Königsindische Verteidigung", "King's Indian Defense"],
  ["d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 f2f3", "E80", "Königsindisch: Sämisch-Variante", "King's Indian Defense: Sämisch Variation"],
  ["d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 f2f4", "E76", "Königsindisch: Vierbauernangriff", "King's Indian Defense: Four Pawns Attack"],
  ["d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5", "E92", "Königsindisch: Klassische Variante", "King's Indian Defense: Classical Variation"],
  ["d2d4 g8f6 c2c4 e7e6", "E10", "Indische Verteidigung", "Indian Defense"],
  ["d2d4 g8f6 c2c4 e7e6 b1c3 f8b4", "E20", "Nimzo-Indisch", "Nimzo-Indian Defense"],
  ["d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2", "E32", "Nimzo-Indisch: Klassische Variante", "Nimzo-Indian Defense: Classical Variation"],
  ["d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3", "E40", "Nimzo-Indisch: Rubinstein-System", "Nimzo-Indian Defense: Rubinstein System"],
  ["d2d4 g8f6 c2c4 e7e6 g1f3 b7b6", "E12", "Damenindische Verteidigung", "Queen's Indian Defense"],
  ["d2d4 g8f6 c2c4 e7e6 g1f3 f8b4", "E11", "Bogo-Indisch", "Bogo-Indian Defense"],
  ["c2c4 e7e5", "A20", "Englisch: Sizilianisch im Anzuge", "English Opening: King's English Variation"],
  ["c2c4 e7e5 b1c3 g8f6", "A22", "Englisch: Zweispringersystem", "English Opening: Two Knights Variation"],
  ["c2c4 e7e5 b1c3 b8c6", "A25", "Englisch: Geschlossenes System", "English Opening: Closed"],
  ["c2c4 c7c5", "A30", "Englisch: Symmetrievariante", "English Opening: Symmetrical Variation"],
  ["c2c4 g8f6", "A15", "Englisch: Anglo-Indisch", "English Opening: Anglo-Indian Defense"],
  ["c2c4 e7e6", "A13", "Englisch: Agincourt-Verteidigung", "English Opening: Agincourt Defense"],
  ["c2c4 c7c6", "A11", "Englisch: Caro-Kann-System", "English Opening: Caro-Kann Defensive System"],
  ["g1f3 d7d5", "A06", "Zukertort-Eröffnung", "Zukertort Opening"],
  ["g1f3 d7d5 c2c4", "A09", "Réti-Eröffnung", "Réti Opening"],
  ["g1f3 g8f6 c2c4", "A15", "Réti-Eröffnung", "English Opening: Anglo-Indian Defense"],
  ["g1f3 g8f6 g2g3", "A05", "Königsindischer Angriff", "King's Indian Attack"],
  ["g1f3 d7d5 g2g3", "A07", "Königsindischer Angriff", "King's Indian Attack"],
  ["f2f4 e7e5", "A02", "Bird-Eröffnung: Froms Gambit", "Bird Opening: From's Gambit"],
  ["f2f4 d7d5", "A03", "Bird-Eröffnung: Holländisch im Anzuge", "Bird Opening: Dutch Variation"],
  ["b2b3 e7e5", "A01", "Nimzo-Larsen-Angriff: Moderne Variante", "Nimzo-Larsen Attack: Modern Variation"],
  ["b2b3 d7d5", "A01", "Nimzo-Larsen-Angriff: Klassisch", "Nimzo-Larsen Attack: Classical Variation"],
];

interface TrieNode {
  info: OpeningInfo | null;
  children: Map<string, TrieNode>;
}

function buildTrie(): TrieNode {
  const root: TrieNode = { info: null, children: new Map() };
  for (let i = 0; i < OPENING_BOOK.length; i++) {
    const [uciSeq, eco, de, en] = OPENING_BOOK[i];
    const parts = uciSeq.split(' ');
    let node = root;
    for (let j = 0; j < parts.length; j++) {
      const step = parts[j];
      let next = node.children.get(step);
      if (!next) {
        next = { info: null, children: new Map() };
        node.children.set(step, next);
      }
      node = next;
    }
    node.info = { eco, name: { de, en } };
  }
  return root;
}

const ROOT_TRIE: TrieNode = buildTrie();

/**
 * Recognizes the chess opening from a game's chronological action prefix.
 * Stops matching at the first ability (`hero` / `champ`), resignation, or non-book/evo move,
 * returning the deepest matched ECO opening (or `null` before any book move is played).
 */
export function detectOpening(actions: readonly Action[]): OpeningInfo | null {
  let node: TrieNode | undefined = ROOT_TRIE;
  let best: OpeningInfo | null = null;

  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    if (a.t !== 'move') break;
    const uci = sqName(a.from) + sqName(a.to) + (a.promo ?? '');
    node = node.children.get(uci);
    if (!node) break;
    if (node.info) best = node.info;
  }

  return best;
}
