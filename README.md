# Cat year

Spell a year, or any number up to six digits, with your own cat photos: https://cashlo.github.io/cat-year/

Add photos, a folder or a zip. The page finds the cats, cuts them out, picks the poses that best fit each digit, and lets you adjust them, even bending the tails, before saving a picture. Everything runs in your browser; photos are never uploaded.

The public site uses Google Tag Manager and Google Analytics to count visits and which buttons get used (`js/track.js`). Photos, file names, the greeting's text and the number are never sent.

It is a plain static site with no build step. To run it locally:

    python3 -m http.server

Third-party models and software are listed in [LICENSES.txt](LICENSES.txt).

`sw.js` adds two headers to this site's own files so the browser allows the cat finder to use several processor cores. It stores nothing. If several cores fail, the page uses one.
