# ub Studio website + admin panel

Static website (GitHub se deploy hoti hai) + Supabase backend. Admin panel `admin.html` se poori website edit hoti hai.

## Files

| File | Kaam |
|---|---|
| `index.html`, `about.html` | Public pages (ek hi theme, header/footer shared) |
| `admin.html` | Admin panel (login ke baad) |
| `config.js` | Supabase URL + anon key (sirf yahi file aap ne badalni hai) |
| `assets/site.js` | Header, footer, content loader, portfolio, contact form |
| `assets/theme.css`, `assets/tailwind-config.js` | Shared theme (colors, fonts, animations) |
| `assets/defaults.js` | Fallback content (agar Supabase band ho to bhi site chalti rahe) |
| `supabase/schema.sql` | Tables + security rules + image storage |

## Setup (ek dafa, ~15 minute)

### 1. Supabase project
1. supabase.com par naya project banayen (free plan kaafi hai).
2. **SQL Editor > New query** mein `supabase/schema.sql` ka poora text paste karke **Run** karein.

### 2. Apna admin account
1. **Authentication > Users > Add user**: apna email + strong password (Auto Confirm tick karein).
2. **Authentication > Sign In / Providers** (ya Settings) mein **"Allow new users to sign up"** band kar dein.
3. **SQL Editor** mein yeh run karein (apna email likh kar):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'YOUR_EMAIL@gmail.com'
   on conflict do nothing;
   ```

### 3. config.js
**Project Settings > API** se copy karke `config.js` mein paste karein:
- `SUPABASE_URL`: Project URL
- `SUPABASE_ANON_KEY`: **anon public** key

`service_role` key kabhi is project mein na daalein.

### 4. GitHub + live karna
1. GitHub par **private** repository banayen, in sab files ko upload/push karein.
2. Hosting:
   - **Vercel ya Netlify (free, recommended)**: "Import Git repository" > repo select karein > Deploy. Framework: *Other*, build command khali, output folder khali (root).
   - GitHub Pages: free account par **private repo se Pages nahi chalta** (GitHub Pro chahiye). Public repo mein chal jata hai.
3. Live site par `https://aap-ka-domain/admin.html` kholein aur login karein.

## Admin panel kya kya karta hai

- **Leads**: contact form ki har submission, status (new / contacted / closed), notes, WhatsApp/email shortcut, CSV export.
- **Portfolio**: tile add / edit / delete / hide / order badalna. Har tile ka **text, link (click par khulta hai) aur image** (upload ya URL).
- **Testimonials**: add / edit / hide / order.
- **Page content**: dono pages ka har text, button, link aur image (hero, sections, founder photo, stats, contact info, social links, Services menu, header/footer).
  - Text mein `[[word]]` likhne se woh word orange italic hota hai. Enter dabane se nayi line.
  - Field ke saath **Reset to original** se purana text wapas aa jata hai.

Changes save karne ke baad website refresh par nazar aati hain.

## Nayi cheez editable banani ho
HTML element mein attribute lagayen, admin mein field apne aap aa jati hai:
- Text: `data-edit="home.xyz" data-label="Naam jo admin mein dikhe"`
- Image: `data-edit-img="home.xyz" data-label="..."` (`<img>` par)
- Link: `data-edit-href="home.xyz" data-label-href="..."` (`<a>` par)
- Section ka naam admin mein: parent par `data-group="Home - Section name"`

## Security
- Anon key public hoti hai, yeh normal hai. Asli hifazat **Row Level Security** se hai: visitors sirf website ka content **padh** sakte hain aur contact form **bhej** sakte hain. Leads wo nahi padh sakte.
- Likhne ki ijazat sirf `admins` table wale user ko hai (signup band bhi ho to double protection).
- Admin panel mein typed text kabhi HTML ki tarah nahi chalta (script injection band).

## Dhyan rakhne ki baatein
- Naye leads ka **email/WhatsApp alert apne aap nahi aata**; admin panel mein dekhni hongi. Alert baad mein Supabase Edge Function / webhook se lagaya ja sakta hai.
- Site Tailwind CDN use karti hai (jaisa pehle tha). Baad mein speed ke liye compile karwa sakte hain.
- Portfolio ke starter tiles ke naam/images placeholder hain. Admin se apne real kaam se badal dein.
