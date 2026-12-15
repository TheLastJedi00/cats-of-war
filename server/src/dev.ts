import app from "./app.js";

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`cats-of-war-api rodando em http://localhost:${port}`);
});
