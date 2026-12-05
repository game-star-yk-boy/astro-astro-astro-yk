export type SurvivalScreen = () => void;

export class SurvivalNavigation {
  private history: SurvivalScreen[] = [];
  private current: SurvivalScreen | null = null;

  constructor(private readonly onChange: () => void) {}

  visit(screen: SurvivalScreen, replace = false, previous?: SurvivalScreen): void {
    if (!replace) {
      if (previous) this.history.push(previous);
      else if (this.current) this.history.push(this.current);
    }
    this.current = screen;
    this.onChange();
    screen();
  }

  replace(screen: SurvivalScreen): void {
    this.visit(screen, true);
  }

  back(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.current = previous;
    this.onChange();
    previous();
    return true;
  }

  canGoBack(): boolean {
    return this.history.length > 0;
  }

  reset(): void {
    this.history = [];
    this.current = null;
    this.onChange();
  }
}
