export const files = {
  "main.ts": `// First light in the valley
type Hill = {
  name: string
  mist: number
}

const minimum = 70
const cloudy = (h: Hill) =>
  h.mist >= minimum
const hill = {
  name: "Fern", mist: 84
}
console.log(cloudy(hill))`,
  "main.py": `# Read the first light sensor
from statistics import mean

def sunrise(samples: list[int]) -> float:
    return mean(samples[:3])

readings = [14, 23, 35, 67, 89]
first = sunrise(readings)
print(f"Morning light: {first:.1f} lux")`,
  "main.rs": `// Collect the morning dew
fn droplets(leaves: &[u32]) -> u32 {
    leaves.iter().sum()
}

fn main() {
    let fern = [1, 3, 5, 8, 13];
    let count = droplets(&fern);
    println!("{count} drops of dew");
}`,
  "main.go": `// A trail through the pines
package main

import "fmt"

func main() {
    paths := []string{"Fern", "Fir", "Spruce"}
    for i, path := range paths {
        fmt.Printf("%02d  %s\\n", i+1, path)
    }
}`,
};
export type FileName = keyof typeof files;
export const names = Object.keys(files) as FileName[];
