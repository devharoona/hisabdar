const { app } = require('../backend/server');

const port = Number(process.env.API_PORT || 4000);

app.listen(port, () => console.log(`Hisabdar API listening on http://localhost:${port}`));
