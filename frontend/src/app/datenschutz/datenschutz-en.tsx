import {
  AUFSICHTSBEHOERDE,
  BETREIBER,
  HOSTING,
  NETZWERKDIENST,
  SICHERUNGSSPEICHER,
  SICHERUNG_AUFBEWAHRUNG,
  STAND_EN,
} from "@/lib/rechtliches";
import { Abschnitt, Liste } from "./datenschutz-bausteine";

/**
 * Englische Übersetzung der Datenschutzerklärung (page.tsx).
 *
 * Rechtlich verbindlich ist die deutsche Fassung; das sagt der Hinweis oben
 * auf der Seite (Fassungswahl). Gleiche Gliederung, gleiche Konstanten aus
 * rechtliches.ts - Anschrift, Hoster und Fristen stehen nirgends doppelt.
 *
 * Dieser Text steht bewusst NICHT in i18n/en.ts: Er ist ein zusammenhängender
 * Rechtstext und kein Baukasten aus Sätzen, die an mehreren Stellen vorkommen.
 * Deshalb steht app/datenschutz/ auf der Ausnahmeliste des Wächters
 * oberflaechen-luecken.test.ts.
 *
 * Ändert sich die deutsche Fassung, gehört die Änderung hierher - und STAND_EN
 * in rechtliches.ts auf das Datum von STAND. rechtliches.test.ts erinnert
 * daran und vergleicht die Zahl der Abschnitte.
 */
export function DatenschutzEn() {
  return (
    <>
      <section className="py-12 sm:py-16">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">Privacy Policy</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Dogity is a training diary. To do its job, it stores what you enter – and nothing else. There is no advertising,
          no analytics services, no tracking and no resale of data. This page describes in detail what is stored, why,
          for how long and which rights you have.
        </p>
      </section>

      <Abschnitt titel="1. Who is responsible">
        <p className="text-foreground">
          {BETREIBER.name}
          <br />
          {BETREIBER.strasse}
          <br />
          {BETREIBER.plz} {BETREIBER.ort}
          <br />
          <a
            href={`mailto:${BETREIBER.email}`}
            className="text-primary-text underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {BETREIBER.email}
          </a>
        </p>
        <p>
          No data protection officer has been appointed; the legal requirements for this are not met for a privately
          operated service of this size.
        </p>
      </Abschnitt>

      <Abschnitt titel="2. What data is stored">
        <p>Everything listed here arises because you enter it or use the app:</p>
        <p className="font-medium text-foreground">Account</p>
        <Liste
          punkte={[
            "First and last name, email address",
            "Password – never in plain text, only as a hash that cannot be reversed",
            "optionally, the web address of a profile picture",
            "Time of registration, role (member, trainer, admin)",
          ]}
        />
        <p className="font-medium text-foreground">Dogs</p>
        <Liste
          punkte={[
            "Name, breed, date of birth, sex, notes and – if you upload one – a photo",
            "Training breaks of the dog, if you enter them: the reason (injured, sick or – for bitches – in heat), start and end or “until further notice”, a short note and who entered the break",
            "Health entries of the dog, if you enter them: vaccinations, deworming, parasite protection, vet appointments and other entries with a title (such as “rabies”), date, for appointments the time, “valid until” or “next due”, a short note and who created the entry; also the dog’s weight in kilograms with the date, if you enter it. This is information about the animal and not health data about people within the meaning of Art. 9 GDPR; it is still visible only to you and the co-owners (section 8). There is no photo of the vaccination record – Dogity stores no files for it",
            "Note pad for the next training session, if you note something: a short text (for example what the trainer announced for next time), optionally an exercise from the catalogue, the target (“next training session”, “next week” or a date), whether and when the entry was ticked off and who noted it. In addition, if you give them, the days and the time your dog usually trains",
          ]}
        />
        <p className="font-medium text-foreground">Training</p>
        <Liste
          punkte={[
            "Date, time and duration of the session",
            "Location as a name and – if you use your current position – as coordinates",
            "Weather data for the place and time of the session",
            "Exercises practised with your rating, success and notes",
            "Feedback from your trainers on individual exercises",
            "Your reply to a trainer’s feedback: “Thanks”, “Understood” or a short question",
            "Exam results (date, points, if you wish also per exercise, note) when you complete a goal",
          ]}
        />
        <p className="font-medium text-foreground">Tracks and mantrailing trails (location data)</p>
        <Liste
          punkte={[
            "the recorded track as a series of individual GPS points with timestamp and accuracy",
            "the dog’s path while running the track, likewise as a series of points",
            "evaluations calculated from this: deviation, articles found, hesitations and, for each distraction, whether the dog held the track",
            "in mantrailing: the path of the person being searched for, recorded with the device they carry and stored in your account – that is, the location data of another person",
            "in mantrailing also details about the trail (trail age, double blind, negative trail, scent article as a short text) and, for each search, whether the person was found and how the dog indicated them",
            "for blood tracks (hunting) also details about the laying: method (dab, drip or track shoe), game species, amount of blood in millilitres and minimum standing time in hours",
            "for tracks, the exam level you chose (e.g. IGP 3), so that Dogity can compare target and actual values",
            "for each run, whether it was recorded or taken from a GPX file",
          ]}
        />
        <p className="font-medium text-foreground">Club and groups</p>
        <Liste
          punkte={[
            "Memberships, join requests and invitations to a club including their status and the indication whether the request came through the club’s invitation link or QR code; for an open invitation, the email address the club entered for it",
            "Roles in the club (training, training officer, membership management, board, administration), group membership and the assignment between trainer and dog",
            "planned group sessions that you take part in or lead",
            "your acceptance or decline of a group session including the time of your reply",
            "Club life: your replies to club events and work sessions, announcements, attendance at group training and the member list of the club – described in detail in section 11",
          ]}
        />
        <p className="font-medium text-foreground">Club exams</p>
        <Liste
          punkte={[
            "Entries for exam days of your club: name, your dog (name, breed, age), regulation, starting order and – after the exam – the result with points, if wanted also per exercise, and a short remark; described in detail in section 10",
          ]}
        />
        <p className="font-medium text-foreground">Work sessions of the club</p>
        <Liste
          punkte={[
            "Taking part in work sessions of your club with date, title and hours – entered by the administration of the club",
            "also helpers without a Dogity account: first name and, where known, last name with their sessions – entered by the administration of the club, not by themselves",
          ]}
        />
        <p className="font-medium text-foreground">Sign-up to a group (without an account)</p>
        <Liste
          punkte={[
            "Details that someone enters in a group’s sign-up form, and the trainers’ ticks for them – described in detail in section 9",
          ]}
        />
        <p className="font-medium text-foreground">Trying the app (guest access)</p>
        <p>
          Anyone who uses the app via “Try the app” gets a temporary guest account with made-up sample data; no email
          address and no name are collected for it. The guest account and all data created in it are permanently
          deleted automatically after four hours; no emails are sent to guest accounts. To prevent abuse, the IP
          address is briefly processed in memory to limit requests. How many guest accounts were created on a day and how
          many guests registered afterwards is counted by Dogity only as a daily total – with no link to any person.
        </p>
        <p className="font-medium text-foreground">Other</p>
        <Liste
          punkte={[
            "your learning progress in the theory-test question trainer (Sachkunde) and the results of your practice exams",
            "Notifications within the app",
            "your settings: language, country, time zone (Dogity takes it from your device so that days, deadlines and reminders match your local time), font size, colour-safe display, step length, hidden areas, which tabs the bottom bar shows, chosen sports, whether important notifications are also sent by email and which reminders you receive (for trainers, with the weekdays and time they chose)",
            "which reminders have already been sent to you (kind, session or track or day, time) – only as a note so that a reminder does not arrive twice; described in detail in section 7",
            "Devices on which you have switched on push notifications: the device’s address at its manufacturer’s push service, the device’s keys for encryption, a short label such as “iPhone (Safari)” as well as the time of registration and of the last delivery – described in detail in section 7",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="3. Location data – the most sensitive part">
        <p>
          When recording a track, the app reads your device’s location. This produces a trace accurate to the metre of
          where you were and when – the most personal information Dogity stores. Therefore the following applies:
        </p>
        <Liste
          punkte={[
            "The recording only runs if you start it yourself, and only as long as it is visibly running.",
            "Your browser asks you for permission beforehand; you can withdraw it at any time.",
            "The points stay on Dogity’s server. They go to no map service and to no third party.",
            "The track is visible only to you, co-owners of the dog and trainers to whom the dog is assigned.",
            "If you delete the track or your account, the points disappear with it. Exception: if you delete your account, tracks of a shared dog remain with the other person (see section 12).",
            "If you share a track as an image, it is created on your device – without a map, without coordinates and without times – and Dogity transmits nothing in the process; where you pass the image on is up to you.",
            "If you take a run from a GPX file (for example from your dog's GPS collar), the app reads the file only on your device. Only the trimmed run goes to Dogity; other tracks, waypoints and details in the file stay with you. If it replaces a line recorded by the phone, the old line is deleted.",
            "If you save a track as a GPX file, it is created on your device – with coordinates and times; where you pass it on is up to you.",
          ]}
        />
        <p>
          In mantrailing the same applies to the trail: the path of the person being searched for is recorded with the
          device they carry and is stored in the account of the person who records – so it is the location data of
          another person, who does not need an account. Agree with them beforehand that their path will be recorded.
          The trace is visible to the same people as any track and disappears with it. The details about the trail
          (age, double blind, negative trail, scent article, result and indication behaviour) describe the training and
          are not specially protected data.
        </p>
        <p>
          When entering a training location, you can use your current position. This is a single point, not a recording
          – and voluntary; you can also type the place in by hand.
        </p>
        <p>
          When you walk the heeling pattern on the map, your browser uses your location to show where you are in the
          pattern. It is not stored and is not transmitted to Dogity. As usual, the map loads the section shown (see
          “Map”). This also works without an account; your browser asks you first.
        </p>
      </Abschnitt>

      <Abschnitt titel="4. On what legal basis">
        <Liste
          punkte={[
            "Account, dogs, training sessions, tracks, the note pad for the next training session, club and settings: Art. 6(1)(b) GDPR – without this data the function you registered for does not exist.",
            "Path of the person being searched for in mantrailing: Art. 6(1)(f) GDPR – there is no contract with that person. The legitimate interest is that the person who records can document their training; the intrusion is small because the person walks the path voluntarily and knows about it beforehand. They can object to the storage; the track is then deleted.",
            "Sign-up to a group through a sign-up form (without an account): Art. 6(1)(b) GDPR – see section 9.",
            "Club exams: Art. 6(1)(b) GDPR for the entry and the result, point (f) for the exam readiness – see section 10.",
            "Club life (events, announcements, attendance, member list, public page): see section 11.",
            "Work sessions of the club: Art. 6(1)(f) GDPR – the club’s legitimate interest is to record and recognise the help of its members; there is no obligation to take part. You can object under Art. 21 GDPR (section 13), then the administration removes you. The same applies to helpers without an account.",
            "Emails (welcome, password reset, invitations, join requests and important announcements of your club): Art. 6(1)(b) GDPR – they belong to the account and club functions. Whether you receive the emails about invitations, requests and announcements, you choose at registration (preselected); you can unsubscribe at any time via the link in the email, without signing in, or under Profile → Features.",
            "Push notifications: Art. 6(1)(a) GDPR and Section 25(1) TDDDG (the German Telecommunications Digital Services Data Protection Act) – they only begin once you have switched them on yourself on a device and the browser or operating system has asked you for permission. You can switch them off in the app at any time or withdraw the permission in the device.",
            "Reminders (session the day before, track not yet walked, health of the dog, note pad for training, open feedback, training days, weekly review, one-time nudge towards the first training session): Art. 6(1)(b) GDPR – they belong to the functions you use; you can switch off all except the nudge individually under Profile → Features. The follow-up when no training has been entered for a while: Art. 6(1)(f) GDPR – my interest in you keeping up your diary; you can object at any time, most easily with the “Training days” switch. If they arrive as push, your consent to push from above applies in addition.",
            "Protection against abuse, troubleshooting and operational security: Art. 6(1)(f) GDPR. My legitimate interest is that the service stays available and accounts are not taken over.",
            "You expressly allow your browser to read your location and can withdraw this permission at any time.",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="5. Storage on your device – why there is no cookie banner">
        <p>
          Dogity sets only the two sign-in cookies (first item) and otherwise places a few values in your browser’s local
          storage, and only these:
        </p>
        <Liste
          punkte={[
            "two technically necessary cookies for signing in, holding your sign-in keys – scripts in the browser cannot read them, and they are sent only to Dogity; one is valid for about an hour, the other until you log out, at most 60 days; without them you would be logged out on every page change. In addition, the app keeps in local storage until when the session is valid",
            "your name, your email address and your role, so that the app does not first have to load them at startup",
            "the map type you last chose, the guide level you last chose per dog when laying a track, the font size, whether colour-safe display is on, which notice about news you have already seen, which club you last opened and whether you have hidden the checklist “Set up the club”",
            "whether you chose the light or dark display, which notices you have dismissed (install the app, push, maintenance), for which dog you skipped the question about your usual training days, which dog you last looked at and whether you set markers via watch or headphones",
            "which feedback from your trainer you have already seen (only internal IDs, no text), whether you are a trainer, manage members or belong to a club, and which functions Dogity currently offers – so that the app starts with the right tabs straight away",
            "two technical notes for a short time: that a logout without a connection still has to be completed at the server, and, in the memory of the browser tab, the time at which the app last reloaded itself after an update",
            "if you have switched on push notifications: your device’s address at the push service, so that switching push off can remove it there again",
            "if you choose the language without an account (German or English): this choice, so that it is kept for your next visit – a pure convenience setting that is not sent to the server",
            "most recently loaded dogs, training sessions, goals, statistics and dog pictures as a cache, so that the app starts quickly and shows something even without a connection – it is deleted on logout and when another person logs in; for this, the app remembers the internal ID of the person who last logged in",
            "entries not yet sent, while you are offline – they go to the server as soon as there is a connection again, and only with your own login; if you log out beforehand, they stay on the device until your next login",
            "the abbreviation of an examination regulation, if you registered via its public page – only until you have created your first goal; it preselects the exam there, nothing more",
            "an ongoing GPS recording including locations, so that it survives a reload or crash of the app – it is deleted as soon as it has been saved or discarded",
            "a guided training session in progress (the chosen exercises and how they went), so that it survives a reload of the app – it is deleted as soon as you save or discard it or log out; after six hours it is no longer used",
            "a theory practice exam in progress (the questions drawn and your answers so far) in the memory of the browser tab, so that it survives a reload – it is deleted as soon as you hand in or cancel, and disappears at the latest when you close the tab",
          ]}
        />
        <p>
          All of this serves exclusively to operate the app you called up yourself, and is therefore permitted without
          consent under Section 25(2) TDDDG. None of it leaves your device towards third parties, and none of it serves
          to measure your behaviour. That is why there is nothing to accept or decline here – a banner would ask about
          something that does not happen. Logging out removes login, cache, ongoing recordings, seen feedback and your role in the club; entries not yet sent, map
          type, guide level, font size, colour-safe display, news notice, last opened club, hidden checklist, language choice,
          light or dark display, dismissed notices, skipped question, last viewed dog, markers via watch or headphones, the functions offered and the internal ID of the person who last logged in remain. Clearing the browser data removes everything.
        </p>
        <p>
          It is different with the upstream protection service Cloudflare (see section 6): To distinguish automated
          attacks from humans, it can insert a small check script into the page and set a short-lived security cookie.
          Both serve solely to protect the service and are likewise permitted without consent under Section 25(2) no. 2
          TDDDG.
        </p>
      </Abschnitt>

      <Abschnitt titel="6. Server, log files and backups">
        <p>
          Dogity runs on a rented server at {HOSTING.anbieter}. Location of the servers: {HOSTING.standortEn}. A data
          processing agreement under Art. 28 GDPR exists with the provider; it processes the data exclusively on
          instructions and for the operation.
        </p>
        <p>
          {NETZWERKDIENST.anbieter} sits in front of the server as a protection and relay service. Every request to
          Dogity first runs through Cloudflare’s network: There the encrypted connection to your device is established,
          attacks and mass automated access are repelled, and the request is forwarded, encrypted, to the server.
          Cloudflare processes your IP address and the other connection data in the process; because the encryption
          ends there and is set up anew, the content of the requests also runs through this network. The legal basis is
          Art. 6(1)(f) GDPR – my legitimate interest is a service that stays available and fends off attacks. A data
          processing agreement under Art. 28 GDPR exists with Cloudflare.
        </p>
        <p>
          Cloudflare is headquartered in the {NETZWERKDIENST.sitzEn}. Requests are usually handled in a data centre
          near you; processing in the USA cannot, however, be ruled out. Cloudflare is certified under the EU-US Data
          Privacy Framework, for which the European Commission has determined an adequate level of data protection
          (Art. 45 GDPR). In addition, Cloudflare can ask your browser to report failed connections directly to
          Cloudflare (Network Error Logging), and can convert email addresses on the page into an encrypted form that
          only your browser makes readable again – as protection against address harvesters.
        </p>
        <p>
          When the page is called up, technically necessary connection data arises – IP address, time, requested address,
          browser identifier. They serve operation and the defence against attacks (Art. 6(1)(f) GDPR) and are not
          merged with your account or used for evaluations. To limit mass guessing of passwords, the server also
          briefly counts login attempts per IP address.
        </p>
        <p>
          If you log in or the renewal of your login is rejected, the server records this in its operating log with the
          internal ID of your account and the reason, so that logouts and errors can be traced (Art. 6(1)(f) GDPR).
          These lines contain neither a password nor a token nor an email or IP address. The log exists only on the
          server, starts anew with every new deployment of the application and is limited to about 30 MB at most; older lines are continually
          overwritten.
        </p>
        <p>
          A backup of the database is created daily. It is encrypted before it leaves the server – in such a way that
          only the key for encrypting is on the server, not the one for decrypting. Anyone who gains access to the server
          can therefore not read the backups. They are stored on the server itself and additionally at{" "}
          {SICHERUNGSSPEICHER.anbieter} in storage that is fixed to the {SICHERUNGSSPEICHER.jurisdiktionEn}. A data
          processing agreement under Art. 28 GDPR also exists with this provider.
        </p>
        <p>
          Retention is staggered: {SICHERUNG_AUFBEWAHRUNG.lokal} days on the server, off-site{" "}
          {SICHERUNG_AUFBEWAHRUNG.taeglich} days for the daily versions, {SICHERUNG_AUFBEWAHRUNG.woechentlich} days for
          the weekly ones and {SICHERUNG_AUFBEWAHRUNG.monatlich} days for the monthly ones. If you delete something, it
          is gone from the running app immediately; from the backups it drops out with the respective version, in the
          extreme case after just over thirteen months. Backups are used exclusively for restoration after an
          outage.
        </p>
      </Abschnitt>

      <Abschnitt titel="7. Third-party services">
        <p>Dogity does not embed any analytics, advertising or social media services. These parties are involved:</p>
        <p className="font-medium text-foreground">Map (in your browser)</p>
        <p>
          Your device draws the map itself, from map data that it fetches directly from the{" "}
          <span className="text-foreground">OpenStreetMap Foundation</span> (United Kingdom). For technical reasons,
          the latter learns your IP address and the map section shown. Fonts and symbols of the map are delivered by
          Dogity itself; nothing goes to third parties for them. If you switch to the aerial image, the image tiles come
          from <span className="text-foreground">Esri</span>; data is transferred to the USA in the process. The aerial
          image is only loaded if you select it yourself – the map always starts with OpenStreetMap.
        </p>
        <p className="font-medium text-foreground">Place search and weather (from the server, not from your device)</p>
        <p>
          If you search for a training place, Dogity’s server queries the service{" "}
          <span className="text-foreground">Photon</span> (komoot GmbH, Berlin). For the weather when laying and
          searching a track and – for tracks, blood tracks and trails – for rain and temperature in the time in between, it
          queries <span className="text-foreground">Open-Meteo</span>. In both cases only the request itself goes out –
          search term or coordinates and time or period respectively. Your IP address and your name are
          not transmitted; the services only see Dogity’s server.
        </p>
        <p className="font-medium text-foreground">Emails</p>
        <p>
          Once email sending is set up, Dogity sends emails only in these cases: a welcome email after registration, the
          link to reset your password on request, and – if you have not switched it off – invitations (to a club, to a
          group, as a trainer of a group, to co-ownership of a dog), join requests to those in charge, the
          decision on them, and announcements of your club or group that are marked as important (only title and link, not
          the text). Everything else appears only in the app or as push. At registration you choose whether you receive these emails (the tick is
          preselected). Dogity remembers the language you set there (German or English): emails and push messages come
          in that language until you change it in your profile. The welcome email and each of these emails contain a
          link to unsubscribe that works without logging in; it contains only a signed identifier of your account, no
          details in plain text. The email for resetting the password has no such link, because you requested it
          yourself. Sending is done by a dedicated mail server on Dogity’s server at {HOSTING.anbieter} – without a
          sending service, without any further service provider. It passes the email directly to your email provider,
          encrypted if the latter supports it, and keeps it only until it is accepted – if your provider cannot be
          reached, at most two days. Its log contains recipient address, time and whether delivery worked, not the
          content; it is limited in size and continuously overwritten.
        </p>
        <p>
          If you write to {BETREIBER.email}, {NETZWERKDIENST.anbieter} accepts the email (Email Routing, see section 6)
          and forwards it to my personal mailbox, without storing it itself. I use your message and your address only to
          reply to you (Art. 6(1)(f) GDPR; if it concerns your account, Art. 6(1)(b) GDPR), and delete them when the matter is dealt
          with and no retention obligation exists.
        </p>
        <p className="font-medium text-foreground">Reminders (from the server)</p>
        <p>
          Dogity sends eight kinds of reminders and messages on its own, as a message in the bell and – where you have switched on
          push – as a push message: the day before, for a group session (if you are a member of the group and have not
          declined), for a club event (if you have not declined) and for a work session you have accepted, for a laid track that has not been walked yet (about three hours after laying, as long as walking
          it is still possible and your dog is not on a training break), for your dog’s health (14 days before a
          deadline you entered, such as a vaccination, and on the day itself, and for a vet appointment on the day
          before from 6 pm – to you and the co-owners), for what you noted on the note pad for the next training session (on the day of the training, two hours before – to you and the co-owners; Dogity recognises when your dog trains from your group sessions, your entry or your diary), and – for trainers only – a summary of how many
          training sessions are waiting for feedback. On the days you set as your dog’s training days, you and the co-owners
          get a message with up to two exercises from your plan (two hours before the time you entered, otherwise at 9 am, at
          most one a day and only up to 20 days after the last training session or after you set the days). On Sundays from
          6 pm you get a weekly review with the number and duration of your training sessions, if you trained that week.
          In addition, once, a nudge towards the first training session: three
          days after your first dog, from 6 pm, if no training has been entered for any of your dogs by then. And two
          follow-ups, also from 6 pm: once if no second training day has been entered four days after your first one, and once
          per break if no training has been entered for a dog for three weeks. For this the server looks at the days with an
          entered training session, at entered training breaks and at whether training days are set. You switch off everything
          except the nudge towards the first training session individually under Profile → Features; the two follow-ups belong
          to the “Training days” switch. For the summary, trainers also choose the weekdays and
          the time. The one-time nudge has no switch of its own; as a push message it can be switched off via the push
          setting. Reminders only come between 8 am and 10 pm in your local time and never by email. So that a reminder does not arrive twice, the server remembers which ones it
          has already sent you: kind, session or track or day, and time, without the text. These notes are deleted
          after 60 days, at the latest with your account. Nobody else learns anything from this, apart from the push
          service, which applies to push anyway (see below).
        </p>
        <p className="font-medium text-foreground">Push services of the device manufacturers (from the server)</p>
        <p>
          If you switch on push notifications, the server sends the message to the push service that your browser or
          device specifies for this: <span className="text-foreground">Apple</span> (Safari, on the iPhone only for
          Dogity on the home screen), <span className="text-foreground">Google</span> (Chrome, Android and others),{" "}
          <span className="text-foreground">Mozilla</span> (Firefox) or{" "}
          <span className="text-foreground">Microsoft</span> (Edge on Windows). This service learns the address of your
          device, the time and size of the message – but not the content: it is end-to-end encrypted (RFC 8291), only
          your device can read it. Depending on the provider, processing may also take place in the USA. The services
          are controllers in their own right; they receive only what is necessary for delivery.
        </p>
        <p className="font-medium text-foreground">Ko-fi</p>
        <p>
          The page links to a donation page at Ko-fi. This is an ordinary link, not an embedded window and not a
          script: Nothing goes to Ko-fi unless you tap it yourself. What happens there is governed by Ko-fi’s terms.
        </p>
      </Abschnitt>

      <Abschnitt titel="8. Who else sees your data">
        <p>Within Dogity, other people see only what the collaboration requires:</p>
        <Liste
          punkte={[
            "Co-owners of a dog see its diary in full. Someone only becomes a co-owner by accepting an invitation. Until then the inviting person sees only the email address they entered themselves, and the invited person sees only the dog’s name and who is inviting. You can end your own co-ownership at any time.",
            "Trainers of a group that you have joined yourself or whose invitation you have accepted can look after your dogs. They then see their training sessions, goals and tracks and can give feedback. You are notified as soon as someone looks after one of your dogs; if you leave the group, the supervision ends. You can also end it yourself at any time: Under “Manage” on the dog you see which trainers have insight, and you end the supervision there with a tap. The trainer is notified and no longer sees the dog afterwards.",
            "Acceptances of group sessions: The trainers of the group, the training officer and the administration of the club, and the trainers assigned to the session see by name who accepted or declined. The other members of your group only see numbers, such as “5 acceptances”. If you decline, the trainers of the session receive a notification with your first name.",
            "Training breaks of your dog are seen by you and the co-owners with reason, period and note. Trainers who look after the dog see only that it is on a break and until when – not the reason and not the note. The training plan they see stands still during that time; for that reason they also see the periods of earlier breaks that fall within the plan, but never the history with reasons. Nobody else sees any of this. The server ensures this, not just the display.",
            "Health entries of your dog (vaccinations, deworming, parasite protection, vet appointments, weight) are seen only by you and the co-owners. Trainers who look after the dog see none of it – not even that such entries exist. Nobody else sees them either. The server ensures this, not just the display.",
            "The note pad for your dog’s next training session is seen and changed only by you and the co-owners. Trainers who look after the dog and everybody else see none of it. The server ensures this, not just the display.",
            "Your reply to a trainer’s feedback (“Thanks”, “Understood”, “Question”) is seen by the trainer who gave it and by the owners of the dog; it triggers a notification for the trainer. If the trainer writes new feedback, your reply is reset.",
            "Within a club the roles see different amounts, but never your training diary: Trainers see their groups and the members of those groups. The training officer and the administration see all groups of the club and the entry lists of the exam days (section 10). Membership management and the administration see the member list with name and email address, the join requests – including whether they came through the club’s invitation link – and the invitations; the information the club adds there itself can also be read by the board (section 11). The board and the administration see name, group membership, roles and member-since date of the members as well as aggregated figures for the club (members, groups, sessions, acceptances and exams as totals) – no training diaries and no email addresses.",
            "Work sessions: The administration of the club records who helped. Administration and board see the evaluation with names, you see your own sessions, nobody else; the club overview only shows totals. The same people see the sessions of helpers without an account; they have no view of their own and contact the club or the operators’ contact address for access and deletion.",
            "In the administration, the operator sees aggregated key figures, such as how many of the accounts of the last 30 days have created a dog. These are numbers, not persons; nothing is measured in the browser for this.",
            "Anyone who invites you to a club, to a group, as a trainer of a group or as a co-owner of a dog sees, until you accept, only the email address entered for that – not your name. If you decline, it stays that way.",
            "For technical reasons the operator can access the database, but does so only for troubleshooting and operation.",
          ]}
        />
        <p>
          No disclosure to third parties for advertising or evaluation purposes takes place. Nor does any sale.
          Disclosure to authorities only insofar as I am legally obliged to.
        </p>
      </Abschnitt>

      <Abschnitt titel="9. Sign-up to a group through a sign-up form">
        <p>
          Groups of a club – for example a puppy group – can offer a sign-up form with a link and QR code. Anyone who
          signs up this way does <span className="text-foreground">not need a Dogity account</span> and does not become
          one – unless you later accept a personal link from the trainer (section 11). The following applies to these sign-ups:
        </p>
        <p className="font-medium text-foreground">What data is stored</p>
        <Liste
          punkte={[
            "First and last name, call name and breed of the dog, the dog’s date of birth (“Wurftag”) and phone number – what you enter in the form",
            "the time of the sign-up",
            "what the trainers note about it: on which days you were there with your dog, whether payment has been made, and – if they create one – a note",
            "for sign-ups that a club has taken over from an earlier form, the timestamp from back then",
          ]}
        />
        <p className="font-medium text-foreground">Purpose</p>
        <p>
          Solely for the club’s organisation of the group: so that the trainers know who has signed up, can call you if
          needed, record attendance and see who has already paid. The details are not used for other purposes, not
          passed on and not sold.
        </p>
        <p className="font-medium text-foreground">Who sees them</p>
        <p>
          The trainers of the group as well as the training officer and the administration of the club to which the group belongs – nobody else. Other members
          of the group, other people who signed up and visitors to the page also do not see the details. Anyone who
          opens the form sees only the name of the club and of the group. When there is a new sign-up, the trainers of
          the group receive a notification in the app that contains the dog’s call name and breed. If a dog moves to
          another group of the same club (for example from the puppy group to the young dog group), the trainers can
          transfer the sign-up there. The trainers of the new group then see the details and receive a notification with
          the call name and breed; the previous group no longer sees them. “Paid” and the attendance of the previous group
          are dropped.
        </p>
        <p className="font-medium text-foreground">Legal basis</p>
        <p>
          Art. 6(1)(b) GDPR: The details are necessary to carry out your sign-up to the group. The tick in the form
          makes this visible; without the details a sign-up is not possible.
        </p>
        <p className="font-medium text-foreground">Deletion</p>
        <Liste
          punkte={[
            "The trainers can delete a sign-up at any time. The attendance ticks disappear with it, permanently.",
            "Sign-ups in which nothing has happened for twelve months – no attendance, no change, nothing marked as paid – are automatically deleted permanently. This is checked daily.",
            "If the group is dissolved, its sign-ups are deleted with it.",
            "How long it takes until a deletion also reaches the database backups is described in section 6.",
          ]}
        />
        <p>
          You can demand access, rectification or deletion from the club with which you signed up, or by message to{" "}
          <a
            href={`mailto:${BETREIBER.email}`}
            className="text-primary-text underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {BETREIBER.email}
          </a>
          . The other rights from section 13 apply to you in the same way.
        </p>
      </Abschnitt>

      <Abschnitt titel="10. Club exams">
        <p>
          Clubs can plan exam days. The exam organisers of the club – training officer and administration – enter the
          participating teams themselves; members do not register in the app. A team is either a member of the club
          with one of their dogs or a guest without a Dogity account.
        </p>
        <p className="font-medium text-foreground">What data is stored</p>
        <Liste
          punkte={[
            "the exam day: date, time, place, name of the judge, registration deadline and a remark",
            "for a member team: the member’s name, their dog (name, breed, age), the exam regulation and the starting order",
            "for a guest team: name of handler and dog and – if the exam organisers enter them – club and breed. This information comes from the exam organisers, not from the guests themselves, and is stored only in this exam",
            "the result of each team: passed, not passed or did not start, the points if the regulation has any, if wanted also per exercise, a short remark, who entered it and when",
            "the exam readiness: If an entered dog has a current goal for the same exam regulation, the exam organisers see the traffic light, the count (secure, wobbly, open) and the list of exercises that are still open or wobbly. The training diary, notes, ratings, training breaks and the state in the theory-test question trainer are never visible in this",
          ]}
        />
        <p className="font-medium text-foreground">What for</p>
        <p>Solely for the club to hold exams: entry list, start list, results.</p>
        <p className="font-medium text-foreground">Who sees it</p>
        <p>
          The entry list including exam readiness and results is seen by the training officer and the administration of
          the club – nobody else. Everybody else in the club only sees that there is an exam day: date, time, place,
          regulations and registration deadline, no teams. For the selection when entering a team, the exam organisers see the names of the club
          members and their dogs (name, breed, age) – only in their own club and only for members whose membership has
          been approved or who hold a role in the club. The club overview for board and administration contains only totals per month (exams, teams,
          passed), no names.
        </p>
        <p className="font-medium text-foreground">Informing the people concerned</p>
        <p>
          Because the member does not confirm anything themselves, they learn of it another way: The owners of the dog
          receive a notification (in the app and, if switched on, as push) when the dog is entered, when the entry is
          withdrawn or the exam is cancelled, and when a result is entered. On the dog’s page “Entered” is shown as long
          as the exam is coming up. A passed result is immediately shown as an achievement on the dog; it then belongs to
          the family, who can change or delete it like any achievement. Anyone who does not agree with the entry should
          contact the club; the exam organisers can remove the team.
        </p>
        <p className="font-medium text-foreground">Legal basis</p>
        <Liste
          punkte={[
            "Entry and result: Art. 6(1)(b) GDPR – taking part in the exam is part of the membership of the club or, for guests, of their registration for the exam with the club.",
            "Exam readiness: Art. 6(1)(f) GDPR – the club’s legitimate interest is that the exam organisers can judge whether an entered team is prepared. The intrusion is small: only the traffic light and open exercises are shown, never the diary, and you are notified of the entry. You can object (Art. 21); the exam organisers then remove the team, and the exam readiness is no longer visible.",
          ]}
        />
        <p className="font-medium text-foreground">Deletion</p>
        <Liste
          punkte={[
            "The information about guests disappears for good when the exam organisers remove the team or delete the exam.",
            "If a member leaves the club, or their dog or account is deleted, the team is detached from their person: name and dog are no longer visible and the list says “Former member”. The result remains without a personal reference for the club’s figures.",
            "Under Profile → “Data & account”, “Download my data” contains your entries (club, date, regulation, dog, result). It does not contain the information about guests, as it belongs to the guests.",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="11. Club life">
        <p>Members of a club share events, announcements and a member list in Dogity. The following applies:</p>
        <p className="font-medium text-foreground">Club events and work sessions</p>
        <Liste
          punkte={[
            "If you accept or decline an event of your club, Dogity stores the reply with its time. The administration sees only numbers, no names.",
            "For work sessions, the administration and the board see who has accepted, so that they can plan. They see declines only as a number; everybody else in the club sees only numbers. Only the hours that the administration ticks off are counted.",
            "If your club has set a target for work hours, you, the administration and the board see how far you are.",
            "Your replies are deleted when you delete your account. If you leave the club, your replies to future events and to all work sessions disappear.",
          ]}
        />
        <p className="font-medium text-foreground">Announcements</p>
        <Liste
          punkte={[
            "Announcements to the club or a group are stored with title, text, time and author. They can be read by the members of the club or the group and by the trainers of the group.",
            "They are deleted after 365 days. If the author deletes their account, the announcement remains until then without a name.",
          ]}
        />
        <p className="font-medium text-foreground">Attendance at group training</p>
        <Liste
          punkte={[
            "The trainers of your group, the training officer and the administration can tick off whether you were there, and they see this. From this you receive a suggestion to add the training session to your diary. They do not see whether you do so.",
            "The attendance is deleted together with your account.",
          ]}
        />
        <p className="font-medium text-foreground">From course to account</p>
        <Liste
          punkte={[
            "If you signed up for a course without an account (section 9), the trainer can give you a personal link that works once and for 14 days. If you accept it, you become a member of the course group, and the trainers learn your name.",
            "Phone number, notes, and payment and attendance status from the sign-up stay with the club. If you delete your account, only the link to the sign-up is removed.",
          ]}
        />
        <p className="font-medium text-foreground">Member list of the club</p>
        <Liste
          punkte={[
            "Membership management and the administration can enter for each person the member number, joining and leaving date, family, a note and, for each year, “fee paid” (no amount, no payment method), and for people without an account also the name. The board can read this.",
            "Your club is responsible for this list; Dogity stores it on the club’s behalf (Art. 28 GDPR).",
            "The information is deleted when you leave the club or delete your account; for people without an account, at the end of the second calendar year after they left.",
            "With an account, you find your information in your data export; otherwise the club provides access.",
          ]}
        />
        <p className="font-medium text-foreground">Public club page</p>
        <Liste
          punkte={[
            "A club can show training times, courses, events, exam days and a contact line publicly, also embedded in its own website. The administration decides what appears.",
            "Dogity does not show names of members or trainers there; a name appears only if the club itself writes it in one of the texts.",
            "Anyone who opens the page or the embedded version connects to Dogity. Only the connection data described in section 6 is generated.",
          ]}
        />
        <p className="font-medium text-foreground">Legal basis</p>
        <Liste
          punkte={[
            "Replies to events and work sessions, announcements, attendance and the personal link: Art. 6(1)(b) GDPR – without this information the function does not exist.",
            "Work hours ticked off and the status against the target: Art. 6(1)(f) GDPR, as described in section 4.",
            "Member list: the club itself determines on what basis it keeps the list; as a rule, this is the membership.",
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="12. How long data is stored">
        <Liste
          punkte={[
            "Account data and everything attached to it: until you delete the account.",
            "Guest access (“Try the app”) with everything created in it: four hours, then permanently deleted automatically.",
            "Individual entries – training sessions, tracks, dogs, training breaks, health entries, entries on the note pad: until you delete them.",
            "Deleted tracks, including their GPS points, runs and stops, are removed for good 30 days after deletion; notifications in the app 90 days after they were created.",
            "Sign-ups to a group without an account (section 9): until the trainers delete them, at the latest twelve months after the last attendance, change or sign-up.",
            "Exam days of the club with entry lists (section 10): until the exam organisers delete them; guest data with the exam or the team. The results remain without a personal reference for the club’s figures.",
            "Work sessions of the club: until the administration removes you or deletes the session, at the latest until the end of the second calendar year after the session (older ones are deleted automatically and for good). If you leave the club or delete your account, only the hours remain, without a link to you. Helpers without an account: until the administration deletes them, at the latest once their last session has been deleted.",
            "Replies to club events and attendance at group training: until you delete your account. Replies to work sessions: until you withdraw them, leave the club or delete your account, at the latest together with the session (section 11).",
            "Announcements to the club or a group: 365 days.",
            "Member list of the club: until you leave the club or delete your account; people without an account until the end of the second calendar year after they left, earlier if the club deletes them.",
            "Login tokens on the server: the short-lived one after one hour, the renewal token after 60 days at the latest.",
            "Devices for push notifications: until you switch off push there, log out or delete your account; a device that the push service no longer knows is removed on the next send.",
            "The note “reminder sent”: 60 days, at the latest until you delete your account.",
            "Emails from Dogity: The mail server keeps them only until your email provider has accepted them, at most two days; its log (recipient, time, delivery) is limited in size and continuously overwritten (section 7).",
            `Emails to ${BETREIBER.email}: until the matter is dealt with, unless a retention obligation exists.`,
            `Database backups: ${SICHERUNG_AUFBEWAHRUNG.lokal} days on the server; off-site ${SICHERUNG_AUFBEWAHRUNG.taeglich} days (daily versions), ${SICHERUNG_AUFBEWAHRUNG.woechentlich} days (weekly) and ${SICHERUNG_AUFBEWAHRUNG.monatlich} days (monthly).`,
          ]}
        />
        <p>
          If you delete your account, your access, your dogs including training breaks, health entries and note pad for training, training sessions, tracks, goals, settings, your learning
          progress including the results of practice exams, your acceptances of group sessions, club events and work sessions, your attendances, your information in the member list of your club, the devices for push notifications, the notes on reminders sent and your club and group
          memberships are removed; in the entry lists of your club’s exams only the result remains, without you and your dog. Dogs that you share with someone remain with the other person, including the training sessions and tracks you entered for them;
          your name is no longer attached to them. If you share the dog with several people, they go to the person who
          has been a co-owner the longest. If you do not want to pass something on, delete it beforehand. Where you, as a trainer, have created content for a club, this content remains with the
          club, but the indication of your authorship is removed. Sign-ups to groups that you managed as a trainer
          belong to the club and remain; only the note that you set “paid” or ticked someone off is removed.
        </p>
      </Abschnitt>

      <Abschnitt titel="13. Your rights">
        <p>Under the GDPR you are entitled to:</p>
        <Liste
          punkte={[
            "Access to the data stored about you (Art. 15)",
            "Rectification of incorrect data (Art. 16)",
            "Erasure (Art. 17)",
            "Restriction of processing (Art. 18)",
            "Receiving your data in a portable format (Art. 20)",
            "Objection to processing that is based on legitimate interest (Art. 21)",
          ]}
        />
        <p className="text-foreground">
          For access and erasure you do not have to write to anyone: Under Profile → “Data & account” you find
          “Download my data” – this gives you everything stored as a file – and “Delete account”, which removes your
          account together with its data immediately.
        </p>
        <p>
          For everything else, a message to{" "}
          <a
            href={`mailto:${BETREIBER.email}`}
            className="text-primary-text underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {BETREIBER.email}
          </a>{" "}
          is sufficient.
        </p>
        <p>
          Independently of this, you can lodge a complaint with a data protection supervisory authority (Art. 77 GDPR).
          The supervisory authority responsible for me (the controller) is:
        </p>
        <p className="text-foreground">
          {AUFSICHTSBEHOERDE.name}
          <br />
          ({AUFSICHTSBEHOERDE.nameEn})
          <br />
          {AUFSICHTSBEHOERDE.strasse}
          <br />
          {AUFSICHTSBEHOERDE.plz} {AUFSICHTSBEHOERDE.ort}
        </p>
      </Abschnitt>

      <Abschnitt titel="14. Security">
        <p>
          The connection is encrypted with TLS throughout, also between Cloudflare and the server. Passwords are stored
          only as a hash. Logins run via short-lived tokens that can be revoked on the server side; if a token that has
          already been used is presented again although its successor has been used, all sessions of the account are
          ended (if only the response to a renewal got lost, the login simply continues), and anyone who changes or resets
          their password thereby logs out all other devices. After five wrong passwords in a row, the account is locked
          for a few minutes. The browser may load content only from defined sources (Content Security Policy), and login
          attempts are limited per IP address.
        </p>
      </Abschnitt>

      <Abschnitt titel="15. Automated decisions">
        <p>
          No automated decision with legal effect takes place. However, Dogity creates a training suggestion from your
          own ratings: Exercises that you rate lower are planned more often. This is a suggestion that you can change
          or ignore at any time.
        </p>
      </Abschnitt>

      <Abschnitt titel="16. Children and young people">
        <p>
          Dogity is aimed at adults. Anyone younger than 16 years should only create an account with the consent of
          their parents. If I learn that an account exists without this consent, I delete it.
        </p>
      </Abschnitt>

      <Abschnitt titel="17. Changes">
        <p>
          If a function is added that processes data differently, this text changes with it. The page{" "}
          <a href="/neuerungen" className="text-primary-text underline underline-offset-4">
            Changes (Neuerungen)
          </a>{" "}
          informs about significant changes.
        </p>
      </Abschnitt>

      <p className="border-t border-border/60 py-8 text-xs text-muted-foreground">Last updated: {STAND_EN}</p>
    </>
  );
}
