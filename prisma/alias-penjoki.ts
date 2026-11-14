/**
 * Alias nama penjoki antara Google Sheet client dan master `penjoki`.
 *
 * Dipakai dua tempat yang HARUS memakai aturan yang sama:
 *   • scripts/rebuild-data.ts      → import sheet
 *   • scripts/urutkan-ulang-sheet.ts → menyelaraskan urutan tampil dengan sheet
 *
 * Kunci = nama ternormalisasi (`normNama`). Nilai = nama kanonis di database.
 */
export const ALIAS_PENJOKI: Record<string, string> = {
  "kholil anwar": "Kholilul Anwar",
  "kholul anwar": "Kholilul Anwar",
  "muhammad fawaid": "Kholilul Anwar",
  "ni putu anik": "Ni Putu Anik Pradnyantri",
  "ni kadek risma": "Ni Kadek Risma Arisanti",
  "ni kadek risma arisanti": "Ni Kadek Risma Arisanti",
  "mita lusri": "Mita Lusari",
  "muhamad fahmi affani": "Muhammad Fahmi Affani",
  "muhammad fahmi fanani": "Muhammad Fahmi Affani",
  "alfi fitria": "Alfi Fitria Salsabila",
  "anisa asni": "Annisa Asni",
  "ayu hakikatul": "Ayu Hakikatul Maula",
  "desy amalia": "Desi Amalia",
  "lilis anggreini": "Lilis Anggreni",
};

/** Huruf kecil, tanpa tanda baca, spasi tunggal. */
export function normNama(nilai: unknown): string {
  return String(nilai ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Nama kanonis untuk pencocokan antar sumber. */
export function namaKanonis(nilai: unknown): string {
  const kunci = normNama(nilai);
  return ALIAS_PENJOKI[kunci] ?? kunci;
}
