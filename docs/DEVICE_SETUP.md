# SHOWTIME device setup

SHOWTIME uses three device roles:

- **Host-player phone:** creates the party, is automatically player one, submits answers privately, and controls Start, pause/resume, reveal and Continue.
- **Player phone:** joins with the five-character room code and submits private answers.
- **TV display:** joins as a read-only viewer. It shows the question, animations, reveal and leaderboard; it cannot start or control a game and does not count as a player.

## Cloudflare production (recommended)

1. Connect the `PopcornParty/showtime-family` GitHub repository to a Cloudflare Worker.
2. Use the production branch `main`, root directory `/`, build command `npm run build`, and deploy command `npm run deploy`.
3. Keep the Worker name as `showtime-family`. Wrangler declares the static assets binding and Durable Object; do not create a second room service manually.
4. Open the deployed HTTPS URL on the host-player phone. Choose **Create party · Play & host**, enter a name, and create the room.
5. On each other phone, open the same HTTPS URL, choose **Join as player**, enter the room code and a name.
6. On the TV's browser, open the same HTTPS URL, choose **TV display only**, enter the room code and connect. The host phone also shows a QR/link for the TV device.
7. Rotate player phones to landscape. Keep the host phone online during the show; if it reconnects, its saved host session resumes.

With the Cloudflare Worker deployment, devices can be on different Wi-Fi networks as long as they have internet access and can reach the same deployed URL. No app installation, Bluetooth pairing, or local network discovery is required. All devices join the same room through the Worker WebSocket endpoint.

## Local playtest on one home Wi-Fi

1. Install Node.js 20 or newer on the PC.
2. Clone the repository and run `npm install`, then `npm run dev`.
3. Find the PC's local IPv4 address with `ipconfig`.
4. Open `http://PC-LAN-IP:3000` on the host-player phone and create a party.
5. Connect the other phones and TV device to the same Wi-Fi and open that exact PC LAN URL.
6. Choose the correct role on each device and enter the room code where requested.
7. Allow Node.js through the Windows private-network firewall if prompted. Keep the PC awake and the terminal running.

Local mode needs all devices on the same home network and the PC must stay on. It is for testing; Cloudflare production is the way to play across separate networks.

## Answer privacy and roles

The server stores each answer privately until the reveal. The shared state sent to the TV and other players contains only the number of answers received, not the answer values. The host phone is a normal player for scoring and answer locking; its separate host credential only authorises game controls. A TV viewer has no player identity or host credential.
