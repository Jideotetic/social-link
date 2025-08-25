require("dotenv").config();
const express = require("express");
const axios = require("axios");
const cors = require("cors");
const { AuthDataValidator } = require("@telegram-auth/server");
const { urlStrToAuthDataMap } = require("@telegram-auth/server/utils");

const validator = new AuthDataValidator({
	botToken: process.env.TELEGRAM_BOT_TOKEN,
});

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL, credentials: true }));
app.use(express.json());

// 1️⃣ Generate Discord auth URL for frontend to redirect to
app.get("/auth/discord/start/:token", (req, res) => {
	// Get the token and store it in state for use in the callback route

	const state = Buffer.from(JSON.stringify({ token: "hfjfjhfjhs" })).toString(
		"base64"
	);

	const redirectUri = encodeURIComponent(process.env.DISCORD_REDIRECT_URI);
	const url = `https://discord.com/api/oauth2/authorize?client_id=${process.env.DISCORD_CLIENT_ID}&redirect_uri=${redirectUri}&response_type=code&scope=email+identify&state=${state}`;

	res.redirect(url);
});

// 2️⃣ Handle Discord redirect
app.get("/auth/discord/callback", async (req, res) => {
	const { code, state } = req.query;
	if (!code)
		return res.redirect(`${process.env.FRONTEND_URL}/discord-linked-failed`);

	try {
		// Exchange code for token
		const tokenRes = await axios.post(
			"https://discord.com/api/oauth2/token",
			new URLSearchParams({
				client_id: process.env.DISCORD_CLIENT_ID,
				client_secret: process.env.DISCORD_CLIENT_SECRET,
				grant_type: "authorization_code",
				code,
				redirect_uri: process.env.DISCORD_REDIRECT_URI,
			}),
			{
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
			}
		);

		const accessToken = tokenRes.data.access_token;

		// Get Discord user info
		const userRes = await axios.get("https://discord.com/api/users/@me", {
			headers: { Authorization: `Bearer ${accessToken}` },
		});

		const discordUser = userRes.data;

		console.log("Discord user info:", discordUser);

		// Extract user from state
		// db.users.update({ id: userId }, { discordId: discordUser.id, ... })

		return res.redirect(`${process.env.FRONTEND_URL}/discord-linked-success`);
	} catch (err) {
		console.error(err.response?.data || err.message);
		return res.redirect(`${process.env.FRONTEND_URL}/discord-linked-failed`);
	}
});

// 🔗 POST /auth/telegram/link
app.get(`/auth/telegram/link/:token`, async (req, res) => {
	const fullUrl = `${req.protocol}://${req.get("host")}${req.originalUrl}`;

	const data = urlStrToAuthDataMap(fullUrl);

	try {
		const user = await validator.validate(data);
		console.log(user, req.params.token);

		// You should now look up the user by `req.params.token`, link them like this:
		// db.users.update({ id: user.id }, { telegram: user.telegram });

		return res.redirect(`${process.env.FRONTEND_URL}/telegram-linked-success`);
	} catch (error) {
		console.error(error);
		return res.redirect(`${process.env.FRONTEND_URL}/telegram-linked-failed`);
	}
});

app.listen(3001, () => {
	console.log("API server running at http://localhost:3001");
});
