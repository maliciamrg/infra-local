// Executed through SSH without elevated privileges or changes to the host.
export const STATS_SCRIPT = `
export LC_ALL=C
os_release=/etc/os-release
if [ ! -r "$os_release" ]; then os_release=/usr/lib/os-release; fi
if [ -r "$os_release" ]; then
  awk -F= '/^PRETTY_NAME=/ {
    value=substr($0, index($0, "=")+1);
    quote=substr(value, 1, 1);
    if ((quote=="\\"" || quote==sprintf("%c", 39)) && substr(value, length(value), 1)==quote)
      value=substr(value, 2, length(value)-2);
    if (value!="") print "os\\t" value;
    exit
  }' "$os_release"
fi
kernel=$(uname -sr 2>/dev/null)
if [ -n "$kernel" ]; then printf 'kernel\\t%s\\n' "$kernel"; fi
cpu1=$(awk '/^cpu / { idle=$5+$6; total=0; for (i=2;i<=NF && i<=9;i++) total+=$i; print total, idle; exit }' /proc/stat)
sleep 1
cpu2=$(awk '/^cpu / { idle=$5+$6; total=0; for (i=2;i<=NF && i<=9;i++) total+=$i; print total, idle; exit }' /proc/stat)
awk -v a="$cpu1" -v b="$cpu2" 'BEGIN {
  split(a,x," "); split(b,y," "); total=y[1]-x[1];
  if (total>0) printf "cpu\\t%.1f\\n", 100*(1-(y[2]-x[2])/total)
}'
awk '/^MemTotal:/ { total=$2 } /^MemAvailable:/ { available=$2 }
  END { if (total>0 && available!="") printf "memory\\t%.0f\\t%.0f\\n", (total-available)*1024, total*1024 }' /proc/meminfo
df -Pk / | awk 'NR==2 { printf "disk\\t%.0f\\t%.0f\\n", $3*1024, $2*1024 }'
if command -v nvidia-smi >/dev/null 2>&1; then
  nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits 2>/dev/null |
    awk '{ print "nvidia\\t" $0 }'
fi
if command -v lspci >/dev/null 2>&1; then
  lspci 2>/dev/null | awk 'tolower($0) ~ /vga compatible controller|3d controller|display controller/ { print "gpu\\t" $0 }'
fi
`;

const numeric = (value) => {
  if (value === undefined || value.trim() === '' || !Number.isFinite(Number(value))) return null;
  return Number(value);
};

export function parseStats(output) {
  const result = { os: null, kernel: null, cpuPercent: null, memory: null, disk: null, gpus: [] };
  const detectedGpus = [];
  for (const line of output.split(/\r?\n/)) {
    const [type, ...values] = line.split('\t');
    if (type === 'os' || type === 'kernel') result[type] = values.join('\t').trim() || null;
    if (type === 'cpu') result.cpuPercent = numeric(values[0]);
    if (type === 'memory' || type === 'disk') {
      const used = numeric(values[0]);
      const total = numeric(values[1]);
      if (used !== null && total !== null && total > 0) result[type] = { used, total };
    }
    if (type === 'nvidia') {
      const [name, utilization, memoryUsed, memoryTotal, temperature] = values.join('\t').split(',').map((v) => v.trim());
      if (name) result.gpus.push({
        name, utilizationPercent: numeric(utilization),
        memoryUsedMiB: numeric(memoryUsed), memoryTotalMiB: numeric(memoryTotal),
        temperatureC: numeric(temperature)
      });
    }
    if (type === 'gpu' && values[0]) detectedGpus.push(values.join('\t'));
  }
  if (!result.gpus.length) result.gpus = detectedGpus.map((name) => ({ name }));
  return result;
}

export function sshArgsForHost(name, vars) {
  const host = String(vars.ansible_host || name);
  const user = vars.ansible_user ? String(vars.ansible_user) : '';
  const port = String(vars.ansible_port || 22);
  if (!/^[\w.:[\]-]+$/.test(host) || host.startsWith('-') ||
      (user && !/^[\w.-]+$/.test(user)) || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('Invalid SSH host, user or port in inventory');
  }
  const args = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=6', '-o', 'StrictHostKeyChecking=accept-new', '-p', port];
  if (vars.ansible_ssh_private_key_file) {
    args.push('-o', 'IdentitiesOnly=yes', '-i', String(vars.ansible_ssh_private_key_file));
  }
  args.push(user ? `${user}@${host}` : host, 'sh', '-s');
  return args;
}

export async function collectServerStats(hostvars, runSsh) {
  return Promise.all(Object.entries(hostvars).map(async ([name, vars]) => {
    let args;
    try {
      args = sshArgsForHost(name, vars || {});
    } catch (error) {
      return { name, error: 'Invalid SSH configuration in the inventory. Check the host, user and port.' };
    }
    try {
      const ssh = await runSsh(args, STATS_SCRIPT);
      if (ssh.ok) return { name, stats: parseStats(ssh.stdout) };
    } catch (error) {
      console.error(`Statistics collection failed for ${name}:`, error.message);
    }
    return { name, error: 'SSH connection or data collection failed. Check connectivity and SSH key login in Prerequisites.' };
  }));
}
