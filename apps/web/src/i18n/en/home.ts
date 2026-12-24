import type ar from "../ar/home";

const home: typeof ar = {
  hero: {
    title: "Your seat [at the stadium]\nYour pitch [by the hour]",
    text: "Book tickets for the matches you love, or rent a pitch for your team by the hour, at a final price from the first moment.",
    seat: "Book a seat\nat a match",
    seatText: "Tickets for the next matches",
    pitch: "Book a pitch\nby the hour",
    pitchText: "Football, padel, tennis and basketball",
    promise: "The price you see is all you pay",
    promiseText: "It includes the service fee from the start, with no surprise when you confirm.",
    image: "A football stadium lit up at night with fans in the stands.",
  },
  how: {
    title: "How does Maq3ad work?",
    seat: {
      title: "To book a seat at a match",
      steps: [
        { title: "Choose your match and seat", text: "One exact seat on the stadium map, with its number and category." },
        {
          title: "It is yours for {holdMinutes} minutes",
          text: "Nobody else can take it meanwhile, and the countdown you see is the real deadline.",
        },
        { title: "Confirm and follow the countdown", text: "Your ticket and its QR code are in Bookings and Calendar." },
      ],
    },
    pitch: {
      title: "To book a pitch by the hour",
      steps: [
        { title: "Choose your pitch", text: "Then your day and hour from the times that are free." },
        { title: "A clear price from the start", text: "With the service fee included, and the peak price shown before you choose." },
        { title: "Confirm and keep your reference", text: "Your booking and its time are in Bookings and Calendar." },
      ],
    },
    rules: {
      tickets: {
        title: "Cancelling tickets",
        text: "Until {ticketHours} hours before the match, with a full refund that includes the service fee.",
      },
      pitches: {
        title: "Cancelling a pitch",
        text: "Free until {pitchHours} hours before your time, with a full refund that includes the service fee.",
      },
      fees: { title: "No hidden fees", text: "Every price you see includes the service fee, and it is all you pay." },
    },
  },
};

export default home;
