from langgraph.graph import StateGraph, START, END
from state import ResearchState
from agents import router_node, planner_node, deep_research_node, analyzer_node, synthesizer_node

def create_research_graph():
    """Builds the Financial Deep Research Graph."""
    builder = StateGraph(ResearchState)
    
    # 1. Add Nodes
    builder.add_node("router", router_node)
    builder.add_node("planner", planner_node)
    builder.add_node("researcher", deep_research_node)
    builder.add_node("analyzer", analyzer_node)
    builder.add_node("synthesizer", synthesizer_node)
    
    # 2. Add Edges
    builder.add_edge(START, "router")
    builder.add_edge("router", "planner")
    builder.add_edge("planner", "researcher")
    
    # Condition: If approved, we start researching. In Streamlit, we loop manually.
    
    def should_continue(state: ResearchState):
        """Routing logic after researcher node."""
        if state["status"] == "analyzing":
            return "analyzer"
        return "researcher" # Continue looping

    builder.add_conditional_edges(
        "researcher",
        should_continue,
        {
            "analyzer": "analyzer",
            "researcher": "researcher"
        }
    )
    
    builder.add_edge("analyzer", "synthesizer")
    builder.add_edge("synthesizer", END)
    
    return builder.compile()
