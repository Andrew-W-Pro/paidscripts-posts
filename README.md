# Paidscripts Posts

A free Windows app for scripters. You give it a video and its funscripts, and it builds one release and posts it to [paidscripts.fun](https://paidscripts.fun), EroScripts, Patreon and any other site you sell on.

**Download:** Paidscripts Posts is for scripters, so the download is on [paidscripts.fun/tools/posts](https://paidscripts.fun/tools/posts) once your scripter page is on. The guide is there too.

This code is public so anyone can check what the app does with their files and logins.

![The Builder](docs/pictures/posts-builder.webp)

## What it does

- Builds the post for you: a preview clip with the motion graph, speed and length info, tags, and a censored Patreon picture where you circle the faces and everything else is blurred.
- Posts it to your Paidscripts.fun page with your Post tool key. Then it posts an EroScripts topic, and walks you through Patreon and your other sites (Ko-fi, Payhip, Gumroad, SubscribeStar, Fansly or your own).
- When everything is up, it links every place to every other place.
- Adds **Create Paidscripts post** to the right-click menu for videos.

## What it does on your PC

- Your logins, settings and Post tool key stay in `%APPDATA%\Paidscripts Posts` on your PC.
- Your videos are never uploaded. Only what goes in the post (preview clips, pictures and script files) is sent to the sites you post on.
- The installer only adds a Start menu shortcut and the right-click entries, in your own part of the registry. No admin rights are needed. `Uninstall Paidscripts Posts.bat` removes them again.

## Install

You need [Node.js](https://nodejs.org) (the LTS version) and Windows.

1. Download the zip from [paidscripts.fun/tools/posts](https://paidscripts.fun/tools/posts) and unzip it into a folder you'll keep, like `Documents\Paidscripts Posts`.
2. Double-click `Install Paidscripts Posts.bat`.
3. Start **Paidscripts Posts** from the Start menu. In **Settings › Paidscripts.fun**, paste your Post tool key from the Scripters Settings page on paidscripts.fun.

## Running from the code

```
npm install
npm start
```

## Licence

Copyright (c) 2026 Paidscripts. All rights reserved. You're welcome to read this code and run it to check it. Please don't publish changed copies of it.
