# חקר החלל - המשימות

<div dir="rtl">

## איך עורכים את המשחק (בלי לכתוב קוד)

כל המשחק – טקסטים, תמונות, קודים ותשובות – נמצא בקובץ אחד: **`game.yaml`**.

1. ב-GitHub לוחצים על הקובץ `game.yaml` ואז על סמל העיפרון ✏️ (Edit).
2. משנים את הטקסט הרצוי. **שומרים על הרווחים בתחילת השורות** – הם חשובים.
3. למטה לוחצים **Commit changes**. אחרי דקה-שתיים האתר מתעדכן.

### דוגמאות לשינויים נפוצים
- **לשנות טקסט:** מחפשים את המשפט ומשנים אותו. טקסט ארוך כתוב אחרי `text: |` – כל השורות שלו מוזזות פנימה באותה מידה.
- **לשנות קוד/תשובה:** מחפשים `answer:` ומשנים את המספר. משאירים את המירכאות: `answer: "1846"`. כמה תשובות נכונות: `"אור|איסוף אור"`.
- **להחליף תמונה:** מעלים תמונה לתיקייה `assets` (Add file → Upload files) ומשנים את השם אחרי `image:`.
- **סרטון:** `video: https://youtu.be/...`

### אם משהו נשבר
אם האתר מציג "יש שגיאה בקובץ game.yaml" – מופיע מספר השורה הבעייתית. בדרך כלל זו הזחה (רווחים) או מירכאות חסרות. אפשר תמיד לחזור לגרסה קודמת דרך History.

### בדיקה
- `?reset` בסוף הכתובת – מתחיל את המשחק מחדש (המשחק זוכר איפה השחקן עצר).
- `?screen=שם-המסך` – קפיצה ישירה למסך (שימושי לקודי QR).

</div>

## Editing (English)

Everything lives in **`game.yaml`**; `engine.js`, `style.css` and `index.html` are the shared engine and normally stay untouched.
Edit `game.yaml` on GitHub (✏️), keep the indentation, commit — GitHub Pages updates within a couple of minutes.
Full format reference: see the comments at the top of `game.yaml`.

### Publishing on GitHub Pages (one time)
Settings → Pages → *Deploy from a branch* → `main` / `(root)` → Save.

### Run locally
```
python -m http.server 8000
```
then open http://localhost:8000 (opening `index.html` directly from disk won't work — browsers block loading `game.yaml` that way).

Converted from Genially: https://view.genially.com/668ce64a9c31b900155ecf70
