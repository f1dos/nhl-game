// Opening UFA pool. Check the NHL tracker, the previous club and subsequent
// season records before adding a name. Absence from a roster alone is insufficient.
// https://www.nhl.com/news/free-agency-signings-nhl-2026-27
// https://api-web.nhle.com/v1/player/{id}/landing
// Ratings and willingness to accept an offer are simulated.
export const unsigned = [
  [8476425, "Joseph LaBate", "C", "1993-04-16", "USA", 14, "L", 196, 102, 66],
  [8474037, "James van Riemsdyk", "LW", "1989-05-04", "USA", 21, "L", 191, 95, 74],
  [8474679, "Gustav Nyquist", "RW", "1989-09-01", "SWE", 14, "L", 180, 82, 72],
  [8475191, "Reilly Smith", "RW", "1991-04-01", "CAN", 19, "L", 185, 84, 74],
  [8475246, "Kevin Connauton", "D", "1990-02-23", "CAN", 44, "L", 188, 93, 66],
  [8475762, "Derek Forbort", "D", "1992-03-04", "USA", 27, "L", 193, 98, 70],
  [8475766, "Austin Watson", "LW", "1992-01-13", "USA", 24, "R", 193, 92, 65],
  [8476438, "Brandon Saad", "LW", "1992-10-27", "USA", 20, "L", 185, 94, 72],
  [8476871, "Tanner Pearson", "LW", "1992-08-10", "CAN", 70, "L", 185, 94, 72],
  [8479339, "Patrik Laine", "LW", "1998-04-19", "FIN", 92, "R", 193, 94, 79],
  [8479402, "Jake Bean", "D", "1998-06-09", "CAN", 24, "L", 185, 87, 72],
  [8482668, "Tristan Lennox", "G", "2002-10-21", "CAN", 35, "L", 191, 93, 62],
] as const;
