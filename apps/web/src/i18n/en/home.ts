import type ar from "../ar/home";

const home: typeof ar = {
  hero: {
    text: "Pick your seat in a 3D stadium and see the view from it before you book, or reserve a pitch for your team by the hour.",
    seat: "Book your seat",
    pitch: "Book a pitch",
    image: "One orange seat among green ones in a stand, looking over a football pitch by day.",
  },
  how: {
    title: "How it works",
    steps: [
      {
        title: "Choose your place or time",
        text: "One exact seat on the stadium map, or a day and an hour on one of the pitches.",
      },
      {
        title: "It is yours for {holdMinutes} minutes",
        text: "Nobody else can take it meanwhile. The countdown you see is the real deadline.",
      },
      {
        title: "Pay with the demo payment",
        text: "The price includes the service fee from the start. No card is asked for and nothing is charged.",
      },
      {
        title: "Follow the countdown",
        text: "Your booking stays in Bookings and Calendar until its day, and you can cancel it there within the cancellation period.",
      },
    ],
  },
};

export default home;
