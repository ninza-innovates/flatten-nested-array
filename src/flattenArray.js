/**
 * An arbitrarily nested array whose leaves are integers.
 *
 * Arrays may be empty and may nest to any depth. At runtime every visited
 * leaf must pass `Number.isInteger`.
 *
 * @typedef {ReadonlyArray<number | NestedIntegerArray>} NestedIntegerArray
 */

/**
 * Flattens a nested array of integers into a new array.
 *
 * Integers are collected from left to right. The input is not mutated, empty
 * arrays that are flattened contribute no values, and successive calls do not
 * share state. Nesting is walked with an explicit stack, so nesting is not
 * limited by the call stack.
 *
 * @param {NestedIntegerArray} arr An arbitrarily nested array of integers.
 * @param {number} [depth=Infinity] How many levels of nesting to flatten.
 * `Infinity` flattens completely. Omitting `depth` or passing `undefined`
 * does that. `0` copies the top level only. A nested array past this limit
 * is the original array and is not validated further. Must be a non-negative
 * integer or `Infinity`.
 * @returns {Array<number | NestedIntegerArray>} Integers from `arr`, in
 * encounter order. Nested arrays remain only where `depth` stops the walk.
 * When `depth` is omitted or `undefined`, the array contains only integers.
 * @throws {TypeError} If `arr` is not an array ("Input must be an array").
 * @throws {TypeError} If `depth` is not a non-negative integer or `Infinity`
 * ("Depth must be a non-negative integer or Infinity").
 * @throws {TypeError} If a visited value is neither an integer nor an array,
 * or the index is a sparse hole
 * ("Array must contain only integers or nested arrays"). A hole is an index
 * the array does not own, even when the prototype chain has a value there.
 * @throws {TypeError} If an entered array refers back to itself through the
 * current path ("Array must not contain circular references"). The same
 * nested array may still appear in more than one place. A cycle past
 * `depth` is left in place.
 * @example
 * flattenArray([[1, 2, [3]], 4]);
 * // => [1, 2, 3, 4]
 * @example
 * flattenArray([1, [2, [3, [4]]]], 1);
 * // => [1, 2, [3, [4]]]
 */
function flattenArray(arr, depth = Infinity) {
  if (!Array.isArray(arr)) {
    throw new TypeError("Input must be an array");
  }

  if (depth !== Infinity && !(Number.isInteger(depth) && depth >= 0)) {
    throw new TypeError(
      "Depth must be a non-negative integer or Infinity"
    );
  }

  const result = [];
  const ancestors = new WeakSet();
  const stack = [{ array: arr, index: 0, depth }];
  ancestors.add(arr);

  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    const { array } = frame;

    if (frame.index >= array.length) {
      ancestors.delete(array);
      stack.pop();
      continue;
    }

    // An empty slot is not an element. Reading the index would otherwise
    // accept a value inherited from the prototype chain.
    if (!Object.hasOwn(array, frame.index)) {
      throw new TypeError(
        "Array must contain only integers or nested arrays"
      );
    }

    const item = array[frame.index];
    frame.index += 1;

    if (Array.isArray(item)) {
      if (frame.depth === 0) {
        result.push(item);
      } else if (ancestors.has(item)) {
        throw new TypeError("Array must not contain circular references");
      } else {
        ancestors.add(item);
        stack.push({ array: item, index: 0, depth: frame.depth - 1 });
      }
    } else if (Number.isInteger(item)) {
      result.push(item);
    } else {
      throw new TypeError(
        "Array must contain only integers or nested arrays"
      );
    }
  }

  return result;
}

module.exports = flattenArray;

/**
 * True when the JSON number `source` is exactly the integer `value`.
 *
 * `JSON.parse` has already rounded: `9007199254740993` becomes a different
 * integer, `1.0000000000000001` becomes `1`, `1e-400` becomes `0`, and
 * `1e309` becomes `Infinity`. Comparing with `Number(source)` repeats that
 * rounding, so the token is evaluated as a decimal integer. Call this only
 * for integers and non-finite values. Exact spellings such as `1.0`, `1e2`,
 * and `1e0000000000000001` match. Leading zeros in an exponent do not change
 * the value.
 *
 * @param {string} source The JSON number token.
 * @param {number} value The number `JSON.parse` produced from `source`.
 * @returns {boolean}
 */
function jsonIntegerIsExact(source, value) {
  if (!Number.isFinite(value)) {
    return false;
  }

  const match = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(
    source
  );
  if (!match) {
    return false;
  }

  const negative = match[1] === "-";
  const whole = match[2];
  const frac = match[3] || "";
  const expDigits = match[4];
  const digits = whole + frac;

  if (/^0+$/.test(digits)) {
    return negative ? Object.is(value, -0) : Object.is(value, 0);
  }

  let exp = 0;
  if (expDigits) {
    const expSign = expDigits[0] === "-" ? -1 : 1;
    // Leading zeros do not make the exponent large: `1e0000000000000001`
    // is 10. Count only the significant digits. More than 15 of those is
    // 0 or non-finite for a non-zero significand, and it is not a faithful
    // integer. All-zero digits were handled above (`0e<huge>`).
    const expBody = expDigits.replace(/^[+-]/, "").replace(/^0+/, "");
    if (expBody.length > 15) {
      return false;
    }
    if (expBody.length > 0) {
      exp = expSign * Number(expBody);
    }
  }

  const scale = exp - frac.length;
  const significantLength = digits.replace(/^0+/, "").length;
  let int;

  if (scale < 0) {
    const divExp = -scale;
    // 10^divExp has more digits than the significant source, so it cannot
    // divide that integer evenly.
    if (divExp >= significantLength) {
      return false;
    }
    const numerator = BigInt(digits);
    const divisor = 10n ** BigInt(divExp);
    if (numerator % divisor !== 0n) {
      return false;
    }
    int = numerator / divisor;
  } else if (significantLength + scale > 309) {
    // More than 309 digits is past Number.MAX_VALUE, so it cannot be finite.
    return false;
  } else {
    int = BigInt(digits) * 10n ** BigInt(scale);
  }

  if (negative) {
    int = -int;
  }
  if (int === 0n) {
    return negative ? Object.is(value, -0) : Object.is(value, 0);
  }
  return BigInt(value) === int;
}

/**
 * Index just after the JSON string that opens at `start`.
 *
 * `start` points at the opening quote. Escapes are skipped so a quote or
 * digit inside the string is not read as syntax. Valid JSON is scanned, so
 * the string has a closing quote.
 *
 * @param {string} source
 * @param {number} start
 * @returns {number}
 */
function skipJsonString(source, start) {
  let i = start + 1;
  const n = source.length;

  while (i < n) {
    const c = source[i];
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (c === '"') {
      return i + 1;
    }
    i += 1;
  }

  return n;
}

/**
 * Index just after the JSON number that opens at `start`.
 *
 * Returns `start` when the text there is not a number. `JSON.parse` has
 * already accepted `source`, so a real number token matches this grammar.
 *
 * @param {string} source
 * @param {number} start
 * @returns {number}
 */
function scanJsonNumber(source, start) {
  const isDigit = (c) => c >= "0" && c <= "9";
  let i = start;
  const n = source.length;

  if (source[i] === "-") {
    i += 1;
  }
  if (i >= n || !isDigit(source[i])) {
    return start;
  }
  if (source[i] === "0") {
    i += 1;
  } else {
    while (i < n && isDigit(source[i])) {
      i += 1;
    }
  }
  if (source[i] === ".") {
    i += 1;
    if (i >= n || !isDigit(source[i])) {
      return start;
    }
    while (i < n && isDigit(source[i])) {
      i += 1;
    }
  }
  if (source[i] === "e" || source[i] === "E") {
    let j = i + 1;
    if (source[j] === "+" || source[j] === "-") {
      j += 1;
    }
    if (j >= n || !isDigit(source[j])) {
      return start;
    }
    while (j < n && isDigit(source[j])) {
      j += 1;
    }
    i = j;
  }

  return i;
}

/**
 * Throws when a JSON number token in `source` is not exactly that integer.
 *
 * Call this only after `JSON.parse` has accepted `source`. Tokens are scanned
 * iteratively, including inside arrays nested past the call stack. A
 * `JSON.parse` reviver walks that nesting with recursive calls and throws
 * `Maximum call stack size exceeded` before `flattenArray` can run. Digits
 * inside strings are not number tokens.
 *
 * @param {string} source JSON text that `JSON.parse` has accepted.
 * @throws {TypeError} If a number token is not exactly an integer
 * ("JSON number … is not an exact integer").
 */
function rejectInexactJsonIntegers(source) {
  const n = source.length;
  let i = 0;

  while (i < n) {
    const c = source[i];
    if (c === '"') {
      i = skipJsonString(source, i);
      continue;
    }
    if (c === "-" || (c >= "0" && c <= "9")) {
      const end = scanJsonNumber(source, i);
      if (end === i) {
        i += 1;
        continue;
      }
      const token = source.slice(i, end);
      const value = JSON.parse(token);
      if (
        (Number.isInteger(value) || !Number.isFinite(value)) &&
        !jsonIntegerIsExact(token, value)
      ) {
        const shown =
          token.length > 48 ? `${token.slice(0, 45)}...` : token;
        throw new TypeError(
          `JSON number ${shown} is not an exact integer`
        );
      }
      i = end;
      continue;
    }
    i += 1;
  }
}

/**
 * Formats a flat list of integers for the CLI.
 *
 * Spacing matches a short `util.inspect` array. Every element is included.
 * Each integer is its exact decimal: the default number format prints `2^63`
 * as `9223372036854776000` and `10^21` as `1e+21`.
 *
 * @param {Array<number>} result Integers produced by a full flatten.
 * @returns {string}
 */
function formatFlattenedResult(result) {
  if (result.length === 0) {
    return "[]";
  }

  const parts = result.map((value) =>
    Object.is(value, -0) ? "-0" : BigInt(value).toString()
  );
  return `[ ${parts.join(", ")} ]`;
}

/**
 * Interactive CLI Mode.
 *
 * In a terminal, the prompt reads one line of JSON. Ctrl+D with no line,
 * or a terminal that closes before Enter, is empty input unless text was
 * already typed; that text is parsed. Closing that way does not submit a
 * newline, so the outcome is written on the next line instead of being
 * glued to the prompt or to text already typed. Ctrl+C cancels the prompt
 * and exits 130. Piped input is read until end of file as a single JSON
 * value, so pretty-printed arrays and values with no trailing newline are
 * accepted.
 * Nesting deeper than the call stack is accepted. Piped JSON may be larger
 * than the kernel pipe buffer, and it may arrive after the process starts.
 * The piped prompt is its own line; the result or error follows, so the
 * outcome is not appended to the prompt. A successful flatten prints every
 * element of the result and exits 0.
 * Integers are written with their exact decimal digits.
 * Empty input, invalid JSON, trailing non-JSON text, a JSON number that is
 * not exactly that integer, or a value `flattenArray` rejects prints
 * `Error:` on stderr and exits 1, so a script can tell failure from success.
 */
if (require.main === module) {
  const prompt = "Enter a nested array (example: [[1,2,[3]],4]): ";

  const finish = (answer) => {
    try {
      const parsedInput = JSON.parse(answer);
      rejectInexactJsonIntegers(answer);
      const result = flattenArray(parsedInput);
      console.log("Flattened Result:", formatFlattenedResult(result));
    } catch (error) {
      console.error("Error:", error.message);
      process.exitCode = 1;
    }
  };

  if (process.stdin.isTTY) {
    const readline = require("readline");
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // Enter submits the line. Ctrl+C cancels. A close before Enter, such as
    // Ctrl+D or the terminal ending, parses text already typed. Settle once
    // so that close does not parse a line Enter or Ctrl+C already handled.
    let settled = false;

    rl.on("SIGINT", () => {
      if (settled) return;
      settled = true;
      process.exitCode = 130;
      process.stdout.write("\n");
      rl.close();
    });

    rl.once("close", () => {
      if (settled) return;
      settled = true;
      // Enter already moved to the next line. EOF did not, so end the prompt
      // line before the result or error. Otherwise it is glued to the prompt
      // or to text already typed.
      process.stdout.write("\n");
      finish(rl.line);
    });

    rl.question(prompt, (answer) => {
      if (settled) return;
      settled = true;
      finish(answer);
      rl.close();
    });
  } else {
    // Checking process.stdin.isTTY put fd 0 in non-blocking mode, so a
    // synchronous read throws EAGAIN when the pipe is empty or larger than
    // the kernel buffer. Collect stdin until EOF. Write the prompt only
    // after that, so a full pipe cannot deadlock. End the prompt line.
    // Nothing is waiting for keystrokes, and leaving it open glues the
    // result to the prompt or drops the newline on failure.
    const chunks = [];
    process.stdin.on("data", (chunk) => {
      chunks.push(chunk);
    });
    process.stdin.on("end", () => {
      const answer = Buffer.concat(chunks).toString("utf8");
      process.stdout.write(`${prompt}\n`);
      finish(answer);
    });
  }
}
