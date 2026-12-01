import os from "node:os";

const port = process.env.PORT ?? "3000";
const isPrivate = (address) =>
  /^192\.168\./.test(address) ||
  /^10\./.test(address) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(address);
// WSL / Docker の仮想 NIC はスマホから届かないので除く
const isVirtual = (name) => /vEthernet|WSL|Docker|VirtualBox|VMware/i.test(name);

for (const [name, interfaces] of Object.entries(os.networkInterfaces())) {
  if (isVirtual(name)) continue;
  for (const { family, internal, address } of interfaces ?? []) {
    if (family === "IPv4" && !internal && isPrivate(address)) {
      console.log(`- LAN (${name}): http://${address}:${port}`);
    }
  }
}
