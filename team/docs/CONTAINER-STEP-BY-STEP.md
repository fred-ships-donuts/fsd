# fsd in a container: step by step

This tutorial sets up the fsd environment (Claude, git, Node, agents) inside a **Docker container**, on **Windows, Mac or Linux**. The result is the same as the hub.

⏱️ It takes about **30 minutes** the first time. After that, just start it and use it.

**You will need:**
- your **GitHub**, **Tailscale** and **Claude** accounts;
- the **secrets password** (the one for `secrets.tar.age`);
- the **`team.env`** file of your installation (hub IP, Syncthing ID, private vault address). It lives in the private vault, next to `secrets.tar.age`. The template, with the fields, is `team/setup/team.env.example`;
- access to the **hub** for about 2 minutes, to paste a command there;
- the hub **turned on**.

> **How to use the commands:** copy a line, paste it in the terminal and press **Enter**. Wait for it to finish before the next one.

---

## 1. Install Docker

**Windows**
1. Download **Docker Desktop** from [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/) and install it. Leave the **WSL 2** option checked.
2. Restart the computer.
3. Open Docker Desktop and wait for the whale 🐳 near the clock to stop moving.
4. Your terminal is **Terminal** or **PowerShell**: press ⊞ and type the name.

**Mac**
1. Check your Mac type in  → **About This Mac**: **Apple M1/M2/M3/M4** or **Intel**.
2. Download the right version of **Docker Desktop** from the same link and drag it to **Applications**.
3. Open Docker and wait for the whale 🐳 in the top bar to stop moving.
4. Your terminal is **Terminal**: press ⌘ + Space and type "Terminal".

**Linux** (in the Terminal, which opens with Ctrl + Alt + T)
```
curl -fsSL https://get.docker.com | sudo sh
```
```
sudo usermod -aG docker $USER
```
Then log out of your account and log in again.

**Test:** `docker run --rm hello-world` must show **"Hello from Docker!"**.

> On Windows and Mac, Docker Desktop must be **open** whenever you use the container, even from the terminal.

---

## 2. Download the Dockerfile

1. Create an empty folder named **`fsd`**: in **Documents** on Windows, or in your home folder on Mac and Linux.
2. On GitHub, open `fred-ships-donuts/fsd` and then the file `team/setup/container/Dockerfile`.
3. Click **⬇ Download raw file** and save it in the `fsd` folder. The name must be exactly **`Dockerfile`**, with no `.txt`.
4. Put your **`team.env`** in the same folder. The name must be exactly `team.env`.

---

## 3. Create the container

In the terminal, go into the folder:

- Windows: `cd $HOME\Documents\fsd`
- Mac and Linux: `cd ~/fsd`

**Build the image.** It takes about 5 minutes. Do not forget the **dot** at the end:
```
docker build -t fsd .
```

**Create the container.** Replace `fsd-notebook` with a name of your own, always starting with `fsd-`:
```
docker run -d --name fsd --hostname fsd-notebook --env-file team.env --restart unless-stopped --cap-add NET_ADMIN --device /dev/net/tun -v fsd-home:/home/fsd -v fsd-projects:/media/fsd/Projects fsd
```

> Got an error about `/dev/net/tun`? Run `docker rm -f fsd` and repeat the command **without** `--cap-add NET_ADMIN --device /dev/net/tun`.

> **Turning on the native team** (`FSD_NATIVE=1` in `team.env`)? Use the `docker run` from the "Native team (E6)" section of the [team README](../README.md#container-operation). It has three more `--security-opt`, without which the session sandbox does not start, and four volumes, with all the homes together in `fsd-home-team`.

---

## 4. Configure (only once)

**Enter the container:**
```
docker exec -it fsd entrar
```
From Docker Desktop you can also use **Containers → fsd → Exec tab**. There, type `entrar`.

**Run the wizard:**
```
fsd-setup
```

It does almost everything by itself. When the **yellow 👉** shows up, it is your turn:

| Step | What to do |
|---|---|
| **1. Tailscale** | Open the link it shows, sign in with the **same account as the hub** and click **Connect**. |
| **2. GitHub** | Open the link, paste the 8-letter code and click **Authorize**. |
| **4. Secrets** | Type the password. The letters do not show while you type, and that is normal. |
| **5. Hub** | Copy the `fsd-accept …` line, paste it in a terminal **on the hub** and press Enter. (On the hub, the command is in `~/.local/bin`. If it is not there, run `ln -sfn <repo>/team/bin/fsd-accept ~/.local/bin/`.) |
| **7. Claude** | Press Enter. Claude opens. Type `/login` and follow the link **with the agents' account**: the one in `FSD_CLAUDE_ACCOUNT` in `team.env`, the same as the vault's OAuth token (not the work one). At the end, type `/exit`. Wrong account: the step fails; in Claude, `/logout` and `/login` with the right account. |

It ends with **🎉 Done!**.

> Got an error or closed it by accident? Run `fsd-setup` again. It picks up where it stopped.

> **Copy and paste in the terminal:**
> - Windows: select the text and press Ctrl+C. To paste, Ctrl+V or right-click.
> - Mac: ⌘+C and ⌘+V.
> - Linux: Ctrl+Shift+C and Ctrl+Shift+V.
>
> Ctrl+C **without** selected text interrupts the running command.

---

## 5. Open the code in VS Code

**Only once:** install [VS Code](https://code.visualstudio.com/) and, in the **Extensions** tab, the **Dev Containers** extension by Microsoft.

**To open:**
1. Press **F1** and choose **Dev Containers: Attach to Running Container…**.
2. Choose **/fsd**.
3. The window opens straight into the code. Its terminal, in **Terminal → New Terminal**, is already inside the container.

**Next time:** use **File → Open Recent**.

> Opened an empty folder? Use **File → Open Folder…** and type `/media/fsd/Projects/projetos/fred-ships-donuts`.

---

## Day to day

| I want to… | I do… |
|---|---|
| **Start** | Open Docker Desktop (Windows and Mac). Run `docker start fsd` and open VS Code. |
| **Work** | In the VS Code terminal: `claude`, `git` and `npm`. You watch and command the team from your machine: `fsd-watch`, `fsd-stats`, `fsd-agent <role> claude`, `fsd-stop`. |
| **Stop** | Run `git push`. Wait for `fsd-sync-pair status` to show `to receive 0`. Then, `docker stop fsd`. |

**Using this machine in place of the hub:** at first, the container only **receives** the settings from the hub. When you are going to work on it, and **only with the hub stopped**, run `fsd-sync-pair promote`.

> ✋ One machine at a time: never use Claude in the container and on the hub at the same time.

---

## Common problems

| Message | Fix |
|---|---|
| `Cannot connect to the Docker daemon` | Docker Desktop is closed. Open it and wait for the whale. On Linux: `sudo systemctl start docker`. |
| `permission denied` (Linux) | Log out of your account and log in again, after the `usermod` (step 1). |
| The build mentions `buildx` or `heredoc` (Linux) | Run `sudo apt install docker-buildx`. |
| `container name "/fsd" is already in use` | The container already exists: use `docker start fsd`. |
| `set FSD_HUB in team.env` | The container was created without `--env-file team.env`. Run `docker rm -f fsd` and repeat the command from step 3 in the folder where `team.env` is. |
| Step 1 does not reach the hub | The hub is off or outside Tailscale, or you signed in with another Tailscale account. |
| Step 5 stays on the dots `....` | The `fsd-accept` line was not pasted on the hub, or it failed there. |
| See the service logs | `docker exec fsd tail -20 /var/log/fsd/tunnel.log`. The others are `syncthing.log` and `tailscaled.log`. |

---

## Delete the container

⚠️ This deletes **everything** in it:
```
docker rm -f fsd
```
```
docker volume rm fsd-home fsd-projects
```

On the hub, also delete the three things with the container's name (e.g. `fsd-notebook`):
- the line in `~/.ssh/authorized_keys`;
- the device in Syncthing;
- the machine in the Tailscale admin console.

**Lost or stolen computer:** do this **right away** and rotate all the secrets in the private vault (GitHub App keys, ai-memory and Claude tokens).

> **Shortcut:** are both computers the same type (Intel/AMD with Intel/AMD, or Apple M with Apple M)? Then you can copy the ready image instead of building it: `docker save fsd -o fsd.tar` on one, `docker load -i fsd.tar` on the other. Then follow from "Create the container" on.
