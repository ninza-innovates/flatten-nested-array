const { spawn, spawnSync } = require("child_process");
const path = require("path");

const script = path.join(__dirname, "..", "src", "flattenArray.js");

function runCli(input) {
  return spawnSync(process.execPath, [script], {
    input,
    encoding: "utf8",
  });
}

describe("interactive CLI", () => {
  test("prints the flattened array for valid JSON", () => {
    const result = runCli("[[1,2,[3]],4]\n");

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      "Enter a nested array (example: [[1,2,[3]],4]): "
    );
    expect(result.stdout).toContain("Flattened Result: [ 1, 2, 3, 4 ]");
    expect(result.stderr).toBe("");
  });

  test("prints the piped prompt and the result on separate lines", () => {
    const result = runCli("[[1,2,[3]],4]\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): \n" +
        "Flattened Result: [ 1, 2, 3, 4 ]\n"
    );
  });

  test("ends the piped prompt line when input is rejected", () => {
    const result = runCli("not-json\n");

    expect(result.status).toBe(1);
    expect(result.stdout).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): \n"
    );
    expect(result.stderr).toMatch(/^Error: /);
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("reports invalid JSON on stderr and exits 1", () => {
    const result = runCli("not-json\n");

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/^Error: /);
    expect(result.stderr).toMatch(/JSON/);
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("reports a non-array JSON value and exits 1", () => {
    const result = runCli("42\n");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Error: Input must be an array\n");
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("reports nested non-integers and exits 1", () => {
    const result = runCli("[1,[2.5]]\n");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Error: Array must contain only integers or nested arrays\n"
    );
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("exits 0 for an empty array", () => {
    const result = runCli("[]\n");

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Flattened Result: []");
    expect(result.stderr).toBe("");
  });

  test("flattens JSON with no trailing newline", () => {
    const result = runCli("[[1,2,[3]],4]");

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Flattened Result: [ 1, 2, 3, 4 ]");
    expect(result.stderr).toBe("");
  });

  test("flattens a pretty-printed JSON document", () => {
    const result = runCli("[\n  [1, 2],\n  [3]\n]\n");

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Flattened Result: [ 1, 2, 3 ]");
    expect(result.stderr).toBe("");
  });

  test.each([
    ["empty", ""],
    ["whitespace", "   "],
    ["invalid JSON", "not-json"],
  ])("exits 1 when piped stdin is %s and has no newline", (_label, input) => {
    const result = runCli(input);

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/^Error: /);
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("exits 1 when extra text follows the JSON value", () => {
    const result = runCli("[1,[2]]\nextra\n");

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/^Error: /);
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("prints every element past the default inspect limit", () => {
    const values = Array.from({ length: 101 }, (_, index) => index);
    const result = runCli(
      `${JSON.stringify(values.map((value) => [value]))}\n`
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain(
      `Flattened Result: [ ${values.join(", ")} ]`
    );
    expect(result.stdout).not.toContain("more items");
  });

  test.each([
    ["an integer that rounds", "9007199254740993"],
    ["a negative integer that rounds", "-9007199254740993"],
    ["a fraction that rounds to an integer", "1.0000000000000001"],
    ["a negative fraction that rounds to an integer", "-1.0000000000000001"],
    ["a fraction that underflows to zero", "1e-400"],
    ["a magnitude that overflows", "1e309"],
    ["a power of ten that is not exact", "1e23"],
  ])("rejects a JSON number that is %s", (_label, token) => {
    const result = runCli(`[1, [${token}]]\n`);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      `Error: JSON number ${token} is not an exact integer\n`
    );
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("shortens a long inexact JSON number in the error", () => {
    const token = "12345678901234567890123456789012345678901234567890";
    const result = runCli(`[${token}]\n`);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Error: JSON number 123456789012345678901234567890123456789012345... is not an exact integer\n"
    );
    expect(result.stderr).not.toContain(token);
  });

  test("keeps exact JSON integers, including alternate spellings", () => {
    const result = runCli("[1.0, [1e2, [-0, 9007199254740992]]]\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain(
      "Flattened Result: [ 1, 100, -0, 9007199254740992 ]"
    );
  });

  test("accepts an exact integer when the exponent has leading zeros", () => {
    const result = runCli(
      "[-0e0000000000000001,1e0000000000000000,1e0000000000000001,-5e+00000000000000001,1e-0000000000000000,1.5e0000000000000001,2500e-0000000000000002,1e0000000000000000022]\n"
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain(
      "Flattened Result: [ -0, 1, 10, -50, 1, 15, 25, 10000000000000000000000 ]"
    );
  });

  test("rejects an inexact power of ten when the exponent has leading zeros", () => {
    const token = "1e0000000000000000023";
    const result = runCli(`[1,[${token}]]\n`);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      `Error: JSON number ${token} is not an exact integer\n`
    );
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("rejects a huge exponent that is not only leading zeros", () => {
    const token = "1e-" + "9".repeat(16);
    const result = runCli(`[${token}]\n`);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      `Error: JSON number ${token} is not an exact integer\n`
    );
    expect(result.stdout).not.toContain("Flattened Result:");
  });

  test("prints exact decimals for integers past the safe range", () => {
    const result = runCli("[9223372036854775808, [1e21]]\n");

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain(
      "Flattened Result: [ 9223372036854775808, 1000000000000000000000 ]"
    );
    expect(result.stdout).not.toContain("9223372036854776000");
    expect(result.stdout).not.toContain("1e+21");
  });

  test("does not treat digits inside a JSON string as a number token", () => {
    const result = runCli('["ok \\" 1e309", 2]\n');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Error: Array must contain only integers or nested arrays\n"
    );
    expect(result.stderr).not.toContain("not an exact integer");
  });

  test("flattens JSON nested deeper than the call stack", () => {
    // Same depth the library test uses to get past the call stack.
    let input = "1";
    for (let i = 0; i < 25000; i++) {
      input = `[${input}]`;
    }

    const result = runCli(input);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Flattened Result: [ 1 ]");
  });

  test("flattens piped JSON larger than the kernel pipe buffer", () => {
    // Linux pipe capacity is typically 64KiB. A synchronous stdin read
    // throws EAGAIN once the document no longer fits in that buffer.
    const values = Array.from({ length: 20000 }, (_, index) => index);
    const input = JSON.stringify(values);

    expect(Buffer.byteLength(input)).toBeGreaterThan(65536);

    const result = runCli(`${input}\n`);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): \n" +
        `Flattened Result: [ ${values.join(", ")} ]\n`
    );
  });

  test("reads piped JSON that arrives after the process starts", (done) => {
    const child = spawn(process.execPath, [script]);
    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (status) => {
      try {
        expect(status).toBe(0);
        expect(stderr).toBe("");
        expect(stdout).toBe(
          "Enter a nested array (example: [[1,2,[3]],4]): \n" +
            "Flattened Result: [ 1, 2, 3, 4 ]\n"
        );
        done();
      } catch (error) {
        done(error);
      }
    });

    setTimeout(() => {
      child.stdin.end("[[1,2,[3]],4]\n");
    }, 150);
  });

  test("rejects an inexact JSON number nested deeper than the call stack", () => {
    let input = "1e23";
    for (let i = 0; i < 25000; i++) {
      input = `[${input}]`;
    }

    const result = runCli(input);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Error: JSON number 1e23 is not an exact integer\n"
    );
    expect(result.stdout).not.toContain("Flattened Result:");
  });
});

// The interactive branch runs only when stdin is a TTY. python3 allocates
// the pty; GitHub-hosted Ubuntu images provide it, and CI runs there.
function runCliTTY(input, term = "xterm") {
  const helper = `
import os, pty, select, sys, time
term, node, script = sys.argv[1:]
os.environ["TERM"] = term
payload = sys.stdin.buffer.read()
pid, fd = pty.fork()
if pid == 0:
    os.execv(node, [node, script])
buf = bytearray()

def pump(until_prompt):
    deadline = time.time() + 2
    while time.time() < deadline:
        ready, _, _ = select.select([fd], [], [], 0.1)
        if ready:
            try:
                chunk = os.read(fd, 4096)
            except OSError:
                chunk = b""
            if not chunk:
                break
            buf.extend(chunk)
            if until_prompt and b"): " in buf:
                return None
        wpid, status = os.waitpid(pid, os.WNOHANG)
        if wpid:
            return os.waitstatus_to_exitcode(status)
    wpid, status = os.waitpid(pid, os.WNOHANG)
    if wpid:
        return os.waitstatus_to_exitcode(status)
    return None

status = pump(True)
if status is None and payload:
    os.write(fd, payload)
    status = pump(False)
if status is None:
    os.kill(pid, 9)
    _, status = os.waitpid(pid, 0)
    status = os.waitstatus_to_exitcode(status)
sys.stdout.buffer.write(buf)
raise SystemExit(status)
`;

  const result = spawnSync(
    "python3",
    ["-c", helper, term, process.execPath, script],
    { input: Buffer.from(input), timeout: 8000 }
  );
  const output = Buffer.isBuffer(result.stdout)
    ? result.stdout.toString("utf8")
    : "";
  const cleaned = output
    .replace(/\u001b\[[0-9;]*[A-Za-z]/g, "")
    .replace(/\r/g, "");

  return {
    status: result.status,
    output: cleaned,
    harnessError: Buffer.isBuffer(result.stderr)
      ? result.stderr.toString("utf8")
      : "",
  };
}

describe("terminal prompt", () => {
  test("flattens a line submitted with Enter", () => {
    const result = runCliTTY("[[1,2,[3]],4]\n");

    expect(result.harnessError).toBe("");
    expect(result.status).toBe(0);
    expect(result.output).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): [[1,2,[3]],4]\n" +
        "Flattened Result: [ 1, 2, 3, 4 ]\n"
    );
  });

  test("exits 1 when Ctrl+D closes an empty prompt", () => {
    const result = runCliTTY("\u0004");

    expect(result.harnessError).toBe("");
    expect(result.status).toBe(1);
    expect(result.output).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): \n" +
        "Error: Unexpected end of JSON input\n"
    );
    expect(result.output).not.toContain("Flattened Result:");
  });

  test("exits 130 when Ctrl+C cancels the prompt", () => {
    const result = runCliTTY("\u0003");

    expect(result.harnessError).toBe("");
    expect(result.status).toBe(130);
    expect(result.output).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): \n"
    );
    expect(result.output).not.toContain("Flattened Result:");
    expect(result.output).not.toMatch(/Error: /);
  });

  test("does not flatten text already typed when Ctrl+C cancels", () => {
    const result = runCliTTY("[[1,2]]\u0003");

    expect(result.harnessError).toBe("");
    expect(result.status).toBe(130);
    expect(result.output).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): [[1,2]]\n"
    );
    expect(result.output).not.toContain("Flattened Result:");
  });

  test("parses text already typed when a dumb terminal closes", () => {
    const result = runCliTTY("[[1,2]]\u0004", "dumb");

    expect(result.harnessError).toBe("");
    expect(result.status).toBe(0);
    expect(result.output).toBe(
      "Enter a nested array (example: [[1,2,[3]],4]): [[1,2]]\n" +
        "Flattened Result: [ 1, 2 ]\n"
    );
  });

  test("prints a rejected line on the next line when the terminal closes", () => {
    const result = runCliTTY("nope\u0004", "dumb");

    expect(result.harnessError).toBe("");
    expect(result.status).toBe(1);
    expect(result.output).toMatch(
      /^Enter a nested array \(example: \[\[1,2,\[3\]\],4\]\): nope\nError: /
    );
    expect(result.output.endsWith("\n")).toBe(true);
    expect(result.output).not.toContain("Flattened Result:");
  });
});
