// Derived from the forms in the two films.
export const filmPosts = {
  relay: {
    name: 'Lena Ortiz',
    email: 'lena@example.com',
    Drive: 'Belt drive',
    message: 'The platter slows down about ten minutes into a record.',
  },
  stems: {
    email: 'bea@example.test',
    Flowers: 'Poppies',
    Color: 'Tangerine',
    Stems: '24',
    Finish: 'Blue gingham bow',
  },
};
export const lenaReply =
  "Which model do you use? We'll get this fixed for you right away.";

export type SampleForm = keyof typeof filmPosts;
