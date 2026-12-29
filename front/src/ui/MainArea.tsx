import { Component, createRef, type ReactNode } from "react";

/**
 * Where the main button is. Another button can take its place: the keyboard
 * then goes to the new one, but only if it was here just before that change.
 * Anything remembered for longer could bring the focus back from elsewhere, and
 * the next Enter would end the turn. Only a class can look just before React
 * changes the document.
 */
export class MainArea extends Component<{ children: ReactNode }> {
  private readonly area = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(): boolean {
    return this.area.current?.contains(document.activeElement) ?? false;
  }

  componentDidUpdate(_props: unknown, _state: unknown, wasHere: boolean) {
    if (!wasHere || document.activeElement !== document.body) return;
    this.area.current?.querySelector<HTMLElement>(".main-button")?.focus();
  }

  render() {
    return (
      <div className="board__main" ref={this.area}>
        {this.props.children}
      </div>
    );
  }
}
