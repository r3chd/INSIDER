import { createGameServer } from './app.ts';

const port = Number(process.env.PORT ?? 3000);

createGameServer().listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
