import type { BlogPostMeta } from '@/lib/content/posts';
import type { ContentBlock } from '@/lib/content/blocks';

// Merged Dec 2026 with the former "event-invitation-email-what-to-include" post, which now 301s here (next.config.ts).
// Copy from the "Emlet search titles and descriptions" doc (Dec 5, 2026). Square brackets are placeholders for the reader.
export const meta: BlogPostMeta = {
  "slug": "event-invitation-email-examples",
  "title": "Event Invitation Emails: 6 Examples and 40 Subject Lines",
  "description": "Copy event invitation emails for workshops, open houses, online classes and meetups, plus 40 event subject lines, reminder timing and what to include.",
  "date": "2026-11-02",
  "readTime": "6 min read",
  "category": "Small Business",
  "image": "https://images.pexels.com/photos/5386738/pexels-photo-5386738.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=800",
  "imageAlt": "A calendar, coffee, and laptop laid out on a desk for planning",
  "seoTitle": "Event Invitation Emails: 6 Examples + 40 Subject Lines",
  "seoDescription": "Copy event invitation emails for workshops, open houses, online classes and meetups, plus 40 event subject lines, reminder timing and what to include."
};

export const cta = {
  "heading": "Make the invitation look as good as it reads",
  "body": "Emlet turns your event details into an on-brand invitation and its reminders, ready to send from Klaviyo, Mailchimp, Brevo or MailerLite."
};

export const body: ContentBlock[] = [
  {
    "type": "p",
    "text": "A good event invitation email answers four questions in its first few lines: what is it, when is it, where is it, and how do I say yes. Put the date, time and place near the top, give one reason to come, and end with a single RSVP or ticket button. Send it two to four weeks ahead for an in-person event, or one to two weeks for an online one, then follow up with short reminders. Below are six invitations you can copy, 40 subject lines by event type, and a reminder schedule."
  },
  {
    "type": "h2",
    "text": "What every event invitation needs"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "What it is:",
        "text": "the event's name and one line on what happens there."
      },
      {
        "bold": "When it is:",
        "text": "day, date, start and end time. Add the time zone if anyone joins remotely."
      },
      {
        "bold": "Where it is:",
        "text": "a street address with a map link, or the join link for an online event. Mention parking or access if it matters."
      },
      {
        "bold": "Why come:",
        "text": "one or two reasons, not a list of ten."
      },
      {
        "bold": "What to do now:",
        "text": "one button with a clear label, like RSVP, Get tickets or Save my seat."
      }
    ]
  },
  {
    "type": "p",
    "text": "If seats are limited or there's an RSVP deadline, say so, but only if it's true. An \"Add to calendar\" link under the button helps people actually show up."
  },
  {
    "type": "h2",
    "text": "6 event invitation email examples"
  },
  {
    "type": "h3",
    "text": "1. A free evening at the shop"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "Subject:",
        "text": "Join us Thursday for a free coffee tasting"
      },
      {
        "bold": "Preview text:",
        "text": "6 to 7:30 PM at the shop. Bring a friend."
      },
      {
        "bold": "Copy:",
        "text": "Hi [first name], We're opening the shop after hours on Thursday, [date], for a free tasting. You'll try three new coffees side by side and help us pick the one that goes on the menu. We're keeping it to 20 people so everyone gets a seat at the table."
      },
      {
        "bold": "When:",
        "text": "Thursday, [date], 6 to 7:30 PM"
      },
      {
        "bold": "Where:",
        "text": "[Shop name], [street address]. Street parking is free after 6."
      },
      {
        "bold": "Button:",
        "text": "Save my spot"
      }
    ]
  },
  {
    "type": "h3",
    "text": "2. A paid workshop"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "Subject:",
        "text": "Make your own mug in one morning ($45, 8 seats)"
      },
      {
        "bold": "Preview text:",
        "text": "Clay, glazing and firing included. Saturday at 10."
      },
      {
        "bold": "Copy:",
        "text": "Hi [first name], Our beginner wheel class is back. In two hours you'll throw your own mug, and we'll glaze and fire it for you to pick up two weeks later. There are 8 wheels, so 8 seats. Full refund if you cancel 48 hours ahead."
      },
      {
        "bold": "When:",
        "text": "Saturday, [date], 10 AM to 12 PM"
      },
      {
        "bold": "Where:",
        "text": "[Studio name], [street address]"
      },
      {
        "bold": "Price:",
        "text": "$45, all materials included. Wear clothes that can get muddy."
      },
      {
        "bold": "Button:",
        "text": "Book my seat"
      }
    ]
  },
  {
    "type": "h3",
    "text": "3. An open house or grand opening"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "Subject:",
        "text": "You're invited: our new shop opens Saturday"
      },
      {
        "bold": "Preview text:",
        "text": "Pastries from 9 AM and 10% off everything all day."
      },
      {
        "bold": "Copy:",
        "text": "Hi [first name], After six months of building, our new shop on [street] opens this Saturday, and we'd love you to be one of the first through the door. The first 50 people get a free pastry, and everything is 10% off all day."
      },
      {
        "bold": "When:",
        "text": "Saturday, [date], 9 AM to 5 PM"
      },
      {
        "bold": "Where:",
        "text": "[street address], next to [landmark]"
      },
      {
        "bold": "Button:",
        "text": "Add it to my calendar"
      }
    ]
  },
  {
    "type": "h3",
    "text": "4. An online class"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "Subject:",
        "text": "Live class: plan your spring menu in 45 minutes"
      },
      {
        "bold": "Preview text:",
        "text": "Free on Zoom, Tuesday at 7 PM ET. Recording included."
      },
      {
        "bold": "Copy:",
        "text": "Hi [first name], Next Tuesday I'm running a free 45-minute class on planning a seasonal menu that doesn't blow your food costs. Bring your current menu and leave with a draft for spring. Can't make it live? Register anyway and I'll send the recording."
      },
      {
        "bold": "When:",
        "text": "Tuesday, [date], 7 PM Eastern (4 PM Pacific)"
      },
      {
        "bold": "Where:",
        "text": "Zoom. The link arrives as soon as you register."
      },
      {
        "bold": "Button:",
        "text": "Register free"
      }
    ]
  },
  {
    "type": "h3",
    "text": "5. A VIP or launch night"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "Subject:",
        "text": "VIP night: first look at the spring collection"
      },
      {
        "bold": "Preview text:",
        "text": "Thursday 6 to 8 PM, drinks and 15% off. List members only."
      },
      {
        "bold": "Copy:",
        "text": "Hi [first name], Before the spring collection goes online, we're opening the shop for people on our list. Come see it first, have a drink on us, and take 15% off anything you buy that night. It's a small room, so please RSVP so we know how many glasses to pour."
      },
      {
        "bold": "When:",
        "text": "Thursday, [date], 6 to 8 PM"
      },
      {
        "bold": "Where:",
        "text": "[Store name], [street address]"
      },
      {
        "bold": "Button:",
        "text": "RSVP"
      }
    ]
  },
  {
    "type": "h3",
    "text": "6. A community potluck"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "Subject:",
        "text": "Potluck Sunday: bring a dish, we'll bring the music"
      },
      {
        "bold": "Preview text:",
        "text": "1 PM in the garden. Reply and tell us what you're bringing."
      },
      {
        "bold": "Copy:",
        "text": "Hi [first name], Our spring potluck is on Sunday, [date], from 1 to 4 PM in the garden behind the shop. Bring a dish to share, and we'll handle drinks, plates and a playlist. Reply to this email with what you're bringing so we don't end up with six pasta salads. Rain plan: we move inside."
      },
      {
        "bold": "Button:",
        "text": "I'm in"
      }
    ]
  },
  {
    "type": "h2",
    "text": "Reminder emails: what to send and when"
  },
  {
    "type": "table",
    "headers": [
      "When",
      "What it's for",
      "Example subject line"
    ],
    "rows": [
      [
        "A week before",
        "Nudge people who haven't decided",
        "One week to go: [event] on [day]"
      ],
      [
        "Two days before",
        "Practical details: parking, what to bring",
        "What to know before Saturday"
      ],
      [
        "The day before",
        "Confirm and get them excited",
        "See you tomorrow at 10"
      ],
      [
        "The morning of",
        "Last nudge, or the join link for online events",
        "Today at 7 PM: your join link is inside"
      ],
      [
        "The day after",
        "Thanks, photos or the recording, the next date",
        "Thanks for coming (photos inside)"
      ]
    ]
  },
  {
    "type": "p",
    "text": "Send all of them to people who registered. Send only the week-before reminder to people who haven't, so you don't crowd their inbox."
  },
  {
    "type": "h2",
    "text": "40 event email subject lines"
  },
  {
    "type": "p",
    "text": "Square brackets are yours to fill in. Keep the final line under about 45 characters so it fits on a phone."
  },
  {
    "type": "h3",
    "text": "Workshops and classes"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "Learn to [skill] in one evening"
      },
      {
        "text": "8 seats left: [workshop] on Saturday"
      },
      {
        "text": "Hands-on [skill] class, all materials included"
      },
      {
        "text": "Bring a friend to [workshop] on [day]"
      },
      {
        "text": "Your first [skill] class (no experience needed)"
      },
      {
        "text": "Make your own [thing] with us this Saturday"
      }
    ]
  },
  {
    "type": "h3",
    "text": "Open houses, openings and store events"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "You're invited: our doors open Saturday at 9"
      },
      {
        "text": "Come see the new shop (pastries on us)"
      },
      {
        "text": "Grand opening: 10% off all day Saturday"
      },
      {
        "text": "Open house this Sunday, 11 to 3"
      },
      {
        "text": "Meet the maker: [name] in store Friday"
      },
      {
        "text": "Sip and shop at [store] Thursday night"
      }
    ]
  },
  {
    "type": "h3",
    "text": "Online events and webinars"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "Live on Zoom Tuesday: [topic] in 45 minutes"
      },
      {
        "text": "Free class: [outcome] (recording included)"
      },
      {
        "text": "Save your seat: live Q&A on [topic]"
      },
      {
        "text": "Can't make it live? Get the replay"
      },
      {
        "text": "[Topic], live with [name] on [day] at 7 PM"
      },
      {
        "text": "Join from your couch: free [topic] workshop"
      }
    ]
  },
  {
    "type": "h3",
    "text": "Meetups, community events and potlucks"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "Potluck Sunday: bring a dish, we'll bring the music"
      },
      {
        "text": "What are you bringing to Sunday's potluck?"
      },
      {
        "text": "Coffee, neighbors and a good cause: Saturday at 10"
      },
      {
        "text": "Monthly meetup: [topic], snacks and good people"
      },
      {
        "text": "First Thursday meetup is back"
      },
      {
        "text": "Come for the [food], stay for the people"
      }
    ]
  },
  {
    "type": "h3",
    "text": "VIP nights and launch parties"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "VIP night: first look at the [season] collection"
      },
      {
        "text": "You're on the list: private shopping night Thursday"
      },
      {
        "text": "Launch party: [product] arrives Friday, join us"
      },
      {
        "text": "An early look, just for our subscribers"
      },
      {
        "text": "Members only: 15% off and drinks on Thursday"
      }
    ]
  },
  {
    "type": "h3",
    "text": "Holiday and seasonal events"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "Holiday open house: cocoa, music and gift wrapping"
      },
      {
        "text": "Our spring market is back (and so are the samples)"
      },
      {
        "text": "Small Business Saturday at [store]: here's the plan"
      },
      {
        "text": "Galentine's night: wine, crafts and friends"
      },
      {
        "text": "Summer block party, Saturday from noon"
      }
    ]
  },
  {
    "type": "h3",
    "text": "Reminders and last call"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "One week to go: [event] on [date]"
      },
      {
        "text": "Tomorrow at 10: here's what to bring"
      },
      {
        "text": "Starting in 1 hour: your join link is inside"
      },
      {
        "text": "Last 3 seats for Saturday"
      },
      {
        "text": "Doors open tonight at 6"
      },
      {
        "text": "Missed it? Here's the recording"
      }
    ]
  },
  {
    "type": "h2",
    "text": "When to send an event invitation"
  },
  {
    "type": "ul",
    "items": [
      {
        "bold": "In-person events:",
        "text": "two to four weeks ahead. Paid or ticketed events, and anything people travel to, do better with four to six."
      },
      {
        "bold": "Online events:",
        "text": "one to two weeks ahead. People decide later and forget faster, so the day-of reminder matters most."
      },
      {
        "bold": "Day and time:",
        "text": "send when your list usually opens your emails. Your email tool's reports show this; there's no single best hour that holds for every list."
      }
    ]
  },
  {
    "type": "h2",
    "text": "Make it easy to say yes"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "Use one button and use the same words on it every time."
      },
      {
        "text": "Put the date and time in plain text, not only in an image. Images are often blocked, and the details vanish with them."
      },
      {
        "text": "Make the address tap-to-open on a phone, and add an \"Add to calendar\" link."
      },
      {
        "text": "If it costs money, say the price and the refund policy in the invitation, not after the click."
      }
    ]
  },
  {
    "type": "h2",
    "text": "Details that quietly lose people"
  },
  {
    "type": "ul",
    "items": [
      {
        "text": "No end time, so people can't plan around it."
      },
      {
        "text": "No time zone on an online event."
      },
      {
        "text": "Three buttons (RSVP, Share, Learn more) instead of one."
      },
      {
        "text": "A subject line that names the event but not the day."
      },
      {
        "text": "No reminder at all. Many people who register forget by the day itself."
      }
    ]
  },
  {
    "type": "h2",
    "text": "After the event"
  },
  {
    "type": "p",
    "text": "Send a thank-you within a day: a photo or two, the recording if it was online, and the date of the next one. It's the easiest email to write, and it's when people are most likely to sign up again."
  }
];
