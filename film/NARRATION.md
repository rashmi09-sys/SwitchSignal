# SwitchSignal launch film: narration script

Voice: Cartesia Sonic 3.5, "Jameson" (warm, conversational, American), via Speko. Generated per scene, never sped up.
A second voice ("Kyle") was auditioned on scene 01. ElevenLabs was not used: it needs a paid top-up on the Speko workspace.

| Scene | Picture | Narration |
|---|---|---|
| 01 Problem | Illustrative inbox fills with generic asks, then they are dismissed | Another cold email. Another request for fifteen minutes. But nothing that shows why you should care. |
| 02 Reverse | Pitch → Meeting → Proof rearranges into Proof → Pitch → Conversation | What if we did the work… before asking for the meeting? |
| 03 Reveal | SwitchSignal logo, tagline, Powered by Olostep | Meet SwitchSignal. Built with Olostep, to turn real web data into real reasons to start a conversation. |
| 04 Discover | Real app: search "voice AI" in the saved 172-company directory, Import dialog, Signals funnel (161 / 15 / 0) | First, it finds companies that might need Olostep, or problems people are having with competing products. |
| 05 Research | Real app: Rezora IO in the review queue; phone → AI receptionist → business | Take Rezora. They build AI receptionists. To answer customer questions, those receptionists need reliable information about each business. |
| 06 Olostep | Motion: 2,439 mapped URLs, 5 real pages selected; Map / Scrape / Batch (batch: used earlier in development) | Using Olostep, SwitchSignal explored a public real estate website, and selected the pages containing useful business information. |
| 07 Build & verify | Real Proof Lab: 49 verified, 7 set aside | It turned five pages into forty-nine verified knowledge sections, checking the information against its original source. |
| 08 Proof moment | Real Test answers: "What areas do you serve?" with evidence, then the commission question declined | Five questions answered, with sources. But the sixth? The website never mentions the commission rate. So the agent… refuses to guess. |
| 09 Use cases | Real Proof Lab: knowledge (full prospect proof), jobs (Greenhouse recipe test), prices (store recipe test) | The same approach supports job listings for recruitment companies, product pricing for e-commerce businesses, and knowledge for AI assistants. |
| 10 Pitch | Real Email panel: proof-first subject, best/worst, LinkedIn message, follow-up; private proof page draft | Only then does SwitchSignal write the pitch. A personalized email, LinkedIn message, and follow-ups, built around the work it has already done. |
| 11 Review | Real Outreach review page; "You review. Nothing sends automatically." | You review the evidence. You decide what gets sent. |
| 12 Close | Six steps converge into the logo; SwitchSignal / Prove it before you pitch it. / Powered by Olostep | Don't ask for fifteen minutes to prove your value. Prove your value… before asking for fifteen minutes. |

## Render

```sh
npm ci && npm run web:build && (cd web && npx next start -p 3200 &)
python3 film/make_fonts.py
python3 -c "import json,subprocess;json.dump({f's{i:02d}':float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'film/vo/s{i:02d}.wav'])) for i in range(1,13)},open('film/vo.json','w'))"
cp film/film.mjs film/scenes.mjs film/fonts.css web/ && (cd web && node film.mjs)   # records frames + timeline (playwright resolves from web/)
cp web/timeline.json film/ 2>/dev/null; cd film && python3 build_picture.py
python3 post.py                                   # narration, score, sfx, captions, lockup, final mix
```

Everything in the product scenes is the real production build replaying saved Olostep captures, labelled on screen. The opening inbox is illustrative. The Olostep name is set as text: the official logo file could not be downloaded from this build environment.
